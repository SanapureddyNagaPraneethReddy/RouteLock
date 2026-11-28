
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update, func, text
from sqlalchemy.exc import IntegrityError

from app.models import Reservation, SeatAssignment
from test_guarantees import (
    _register_user,
    _auth_header,
    _create_sample_trip,
)


@pytest.fixture
def setup_trip(client):
    org = _register_user(
        client, "seat_org@example.com",
        "Seat Organiser", "organiser"
    )
    a = _register_user(
        client, "seat_a@example.com", "Passenger A"
    )
    b = _register_user(
        client, "seat_b@example.com", "Passenger B"
    )
    trip = _create_sample_trip(
        client, org["access_token"], 40
    )
    return (
        trip["id"],
        _auth_header(a["access_token"]),
        _auth_header(b["access_token"]),
    )


def hold(client, trip, headers, numbers):
    return client.post(
        "/reservations/hold",
        headers=headers,
        json={
            "trip_id": trip,
            "quantity": len(numbers),
            "seat_numbers": numbers,
        },
    )


def reconcile(client, trip, available, held, confirmed):
    response = client.get(f"/trips/{trip}/reconcile")
    assert response.status_code == 200, response.text
    data = response.json()

    assert data["is_reconciled"] is True
    assert (
        data["available_seats"],
        data["held_seats"],
        data["confirmed_seats"],
    ) == (available, held, confirmed)


# TEST 1: Concurrent requests for the same seat
def test_same_seat_concurrent_requests(
    client, setup_trip, session_factory
):
    trip, a, b = setup_trip
    barrier = Barrier(2)

    def attempt(headers):
        with TestClient(client.app) as worker:
            barrier.wait(timeout=20)
            return hold(worker, trip, headers, [35])

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt, [a, b]))

    assert sorted(
        r.status_code for r in results
    ) == [201, 409]

    winner = next(
        r.json() for r in results
        if r.status_code == 201
    )
    assert winner["seat_numbers"] == [35]

    with session_factory() as db:
        rows = db.scalars(
            select(SeatAssignment).where(
                SeatAssignment.trip_id == trip,
                SeatAssignment.active.is_(True),
            )
        ).all()

        assert len(rows) == 1
        assert rows[0].seat_number == 35

    reconcile(client, trip, 39, 1, 0)


# TESTS 2, 3, 4: Invalid and duplicate seat numbers
@pytest.mark.parametrize(
    "numbers", [[41], [0], [19, 19]]
)
def test_invalid_seat_selection(
    client, setup_trip, numbers
):
    trip, a, _ = setup_trip

    response = hold(client, trip, a, numbers)

    assert response.status_code == 422, response.text
    reconcile(client, trip, 40, 0, 0)


# TEST 5: Confirmation, cancellation and rebooking
def test_confirm_cancel_and_rebook(client, setup_trip):
    trip, a, b = setup_trip

    response = hold(client, trip, a, [19, 20])
    assert response.status_code == 201, response.text

    reservation = response.json()
    rid = reservation["id"]

    headers = {
        **a,
        "Idempotency-Key": "numbered-confirm-1",
    }

    first = client.post(
        f"/reservations/{rid}/confirm",
        headers=headers,
    )

    second = client.post(
        f"/reservations/{rid}/confirm",
        headers=headers,
    )

    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert first.json()["seat_numbers"] == [19, 20]

    reconcile(client, trip, 38, 0, 2)

    assert hold(
        client, trip, b, [20]
    ).status_code == 409

    cancelled = client.post(
        f"/reservations/{rid}/cancel",
        headers=a,
    )

    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["seat_numbers"] == [19, 20]

    reconcile(client, trip, 40, 0, 0)

    assert hold(
        client, trip, b, [19, 20]
    ).status_code == 201

    reconcile(client, trip, 38, 2, 0)


# TEST 6: Automatic seat expiration
def test_expiration_releases_exact_seats(
    client, setup_trip, db_session
):
    trip, a, b = setup_trip

    response = hold(client, trip, a, [35])
    assert response.status_code == 201, response.text

    rid = response.json()["id"]

    db_session.execute(
        update(Reservation)
        .where(Reservation.id == rid)
        .values(
            expires_at=func.now()
            - text("INTERVAL '1 second'")
        )
    )
    db_session.commit()

    reconcile(client, trip, 40, 0, 0)

    expired = client.get(
        f"/reservations/{rid}",
        headers=a,
    )

    assert expired.status_code == 200
    assert expired.json()["status"] == "EXPIRED"
    assert expired.json()["seat_numbers"] == [35]

    assert hold(
        client, trip, b, [35]
    ).status_code == 201

    reconcile(client, trip, 39, 1, 0)


# TEST 7: Database-level duplicate seat prevention
def test_database_rejects_duplicate_active_seat(
    client, setup_trip, session_factory
):
    trip, a, b = setup_trip

    first = hold(client, trip, a, [35])
    second = hold(client, trip, b, [36])

    assert first.status_code == second.status_code == 201

    with session_factory() as db:
        db.add(
            SeatAssignment(
                trip_id=trip,
                reservation_id=second.json()["id"],
                seat_number=35,
                active=True,
            )
        )

        with pytest.raises(IntegrityError) as exc:
            db.flush()

        assert getattr(
            exc.value.orig, "sqlstate", None
        ) == "23505"

        assert (
            exc.value.orig.diag.constraint_name
            == "uq_active_trip_seat"
        )

        db.rollback()

    reconcile(client, trip, 38, 2, 0)
