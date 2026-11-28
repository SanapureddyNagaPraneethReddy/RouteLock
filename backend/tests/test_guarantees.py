from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session, sessionmaker

from app.models import IdempotencyRecord, Reservation, ReservationStatus, Trip


def _register_user(
    client: TestClient,
    email: str,
    full_name: str,
    role: str = "customer",
    password: str = "StrongPass123!",
) -> dict:
    resp = client.post(
        "/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "password": password,
            "role": role,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _create_sample_trip(client: TestClient, organiser_token: str, total_seats: int = 10) -> dict:
    departure = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    resp = client.post(
        "/trips",
        headers=_auth_header(organiser_token),
        json={
            "title": "Express Line 101",
            "origin": "Bengaluru",
            "destination": "Mysuru",
            "departure_time": departure,
            "price_cents": 4500,
            "total_seats": total_seats,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_auth_trip_creation_and_my_bookings(client: TestClient) -> None:
    customer = _register_user(client, "cust1@example.com", "Customer One", role="customer")
    organiser = _register_user(client, "org1@example.com", "Organiser One", role="organiser")

    # Customers cannot create trips.
    departure = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    forbidden = client.post(
        "/trips",
        headers=_auth_header(customer["access_token"]),
        json={
            "title": "Blocked Trip",
            "origin": "A",
            "destination": "B",
            "departure_time": departure,
            "price_cents": 1000,
            "total_seats": 5,
        },
    )
    assert forbidden.status_code == 403

    trip = _create_sample_trip(client, organiser["access_token"], total_seats=8)
    assert trip["available_seats"] == 8

    # Customer logs in and places a hold.
    login_resp = client.post(
        "/auth/login",
        json={"email": "cust1@example.com", "password": "StrongPass123!"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    hold_resp = client.post(
        "/reservations/hold",
        headers=_auth_header(token),
        json={"trip_id": trip["id"], "quantity": 3},
    )
    assert hold_resp.status_code == 201, hold_resp.text
    hold = hold_resp.json()
    assert hold["status"] == "HELD"
    assert hold["quantity"] == 3

    bookings_resp = client.get("/reservations/me", headers=_auth_header(token))
    assert bookings_resp.status_code == 200
    bookings = bookings_resp.json()
    assert len(bookings) == 1
    assert bookings[0]["id"] == hold["id"]


def test_g1_no_overselling_under_concurrent_holds(
    client: TestClient,
    session_factory: sessionmaker[Session],
) -> None:
    """G1: Concurrent holds on limited inventory must never oversell seats."""
    organiser = _register_user(client, "org_g1@example.com", "Org G1", role="organiser")
    trip = _create_sample_trip(client, organiser["access_token"], total_seats=5)

    users = [
        _register_user(client, f"g1_user_{i}@example.com", f"User {i}")
        for i in range(6)
    ]

    def _attempt_hold(token: str) -> tuple[int, dict]:
        # Each worker thread uses its own TestClient instance backed by independent DB sessions.
        with TestClient(client.app) as thread_client:
            resp = thread_client.post(
                "/reservations/hold",
                headers=_auth_header(token),
                json={"trip_id": trip["id"], "quantity": 2},
            )
            return resp.status_code, resp.json()

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda u: _attempt_hold(u["access_token"]), users))

    created = [body for code, body in results if code == 201]
    conflicts = [body for code, body in results if code == 409]

    # 5 seats total, 2 seats per hold -> at most 2 holds (4 seats) can succeed.
    assert len(created) == 2
    assert len(conflicts) == 4

    with session_factory() as db:
        db_trip = db.get(Trip, trip["id"])
        assert db_trip is not None
        assert db_trip.available_seats == 1
        held_sum = db.execute(
            select(func.coalesce(func.sum(Reservation.quantity), 0)).where(
                Reservation.trip_id == trip["id"],
                Reservation.status == ReservationStatus.HELD.value,
            )
        ).scalar_one()
        assert held_sum == 4
        assert db_trip.available_seats + held_sum == db_trip.total_seats


def test_g2_automatic_hold_expiration_after_120_seconds(
    client: TestClient,
    db_session: Session,
) -> None:
    """G2: Holds use DB timestamps (~120s TTL) and expire automatically once elapsed."""
    organiser = _register_user(client, "org_g2@example.com", "Org G2", role="organiser")
    customer1 = _register_user(client, "cust_g2_1@example.com", "Cust 1")
    customer2 = _register_user(client, "cust_g2_2@example.com", "Cust 2")
    trip = _create_sample_trip(client, organiser["access_token"], total_seats=4)

    hold_resp = client.post(
        "/reservations/hold",
        headers=_auth_header(customer1["access_token"]),
        json={"trip_id": trip["id"], "quantity": 4},
    )
    assert hold_resp.status_code == 201
    hold_id = hold_resp.json()["id"]

    # Verify DB-generated TTL is ~120 seconds.
    ttl_seconds = db_session.execute(
        select(func.extract("epoch", Reservation.expires_at - Reservation.created_at)).where(
            Reservation.id == hold_id
        )
    ).scalar_one()
    assert 118 <= float(ttl_seconds) <= 122

    # Force DB timestamp past expiration without sleeping 120 seconds.
    db_session.execute(
        update(Reservation)
        .where(Reservation.id == hold_id)
        .values(expires_at=func.now() - text("INTERVAL '1 second'"))
    )
    db_session.commit()

    # Live availability must automatically reconcile the expired hold and restore all 4 seats.
    avail_resp = client.get(f"/trips/{trip['id']}")
    assert avail_resp.status_code == 200
    avail = avail_resp.json()
    assert avail["available_seats"] == 4
    assert avail["held_seats"] == 0

    # Confirming the expired hold must fail with 409.
    confirm_resp = client.post(
        f"/reservations/{hold_id}/confirm",
        headers={**_auth_header(customer1["access_token"]), "Idempotency-Key": "expired-try"},
    )
    assert confirm_resp.status_code == 409

    # Another user can now hold the released seats.
    rehold = client.post(
        "/reservations/hold",
        headers=_auth_header(customer2["access_token"]),
        json={"trip_id": trip["id"], "quantity": 4},
    )
    assert rehold.status_code == 201


def test_g3_idempotent_confirmation_and_concurrent_retries(
    client: TestClient,
    session_factory: sessionmaker[Session],
) -> None:
    """G3: Confirmation is idempotent per (user, key), stores responses, and survives concurrent retries."""
    organiser = _register_user(client, "org_g3@example.com", "Org G3", role="organiser")
    user_a = _register_user(client, "usera_g3@example.com", "User A")
    user_b = _register_user(client, "userb_g3@example.com", "User B")
    trip = _create_sample_trip(client, organiser["access_token"], total_seats=6)

    hold_a = client.post(
        "/reservations/hold",
        headers=_auth_header(user_a["access_token"]),
        json={"trip_id": trip["id"], "quantity": 2},
    ).json()
    hold_a2 = client.post(
        "/reservations/hold",
        headers=_auth_header(user_a["access_token"]),
        json={"trip_id": trip["id"], "quantity": 1},
    ).json()
    hold_b = client.post(
        "/reservations/hold",
        headers=_auth_header(user_b["access_token"]),
        json={"trip_id": trip["id"], "quantity": 2},
    ).json()

    shared_key = "confirm-shared-key-001"

    def _confirm_a() -> tuple[int, dict]:
        with TestClient(client.app) as thread_client:
            resp = thread_client.post(
                f"/reservations/{hold_a['id']}/confirm",
                headers={**_auth_header(user_a["access_token"]), "Idempotency-Key": shared_key},
            )
            return resp.status_code, resp.json()

    # Fire 5 concurrent confirm retries for User A with the same key.
    with ThreadPoolExecutor(max_workers=5) as pool:
        concurrent_results = list(pool.map(lambda _: _confirm_a(), range(5)))

    assert all(code == 200 for code, _ in concurrent_results)
    bodies = [body for _, body in concurrent_results]
    assert all(b == bodies[0] for b in bodies)
    assert bodies[0]["status"] == "CONFIRMED"

    # User A reusing the same key for a different reservation must be rejected.
    mismatch = client.post(
        f"/reservations/{hold_a2['id']}/confirm",
        headers={**_auth_header(user_a["access_token"]), "Idempotency-Key": shared_key},
    )
    assert mismatch.status_code == 422

    # User B using the exact same Idempotency-Key string for User B's reservation succeeds (user-scoped).
    confirm_b = client.post(
        f"/reservations/{hold_b['id']}/confirm",
        headers={**_auth_header(user_b["access_token"]), "Idempotency-Key": shared_key},
    )
    assert confirm_b.status_code == 200
    assert confirm_b.json()["status"] == "CONFIRMED"

    with session_factory() as db:
        records = db.execute(select(IdempotencyRecord)).scalars().all()
        assert len(records) == 2


def test_g4_server_side_ownership_validation(client: TestClient) -> None:
    """G4: Users cannot view, confirm, or cancel another user's reservation."""
    organiser = _register_user(client, "org_g4@example.com", "Org G4", role="organiser")
    owner = _register_user(client, "owner_g4@example.com", "Owner")
    attacker = _register_user(client, "attacker_g4@example.com", "Attacker")
    trip = _create_sample_trip(client, organiser["access_token"], total_seats=5)

    hold = client.post(
        "/reservations/hold",
        headers=_auth_header(owner["access_token"]),
        json={"trip_id": trip["id"], "quantity": 2},
    ).json()

    assert (
        client.get(f"/reservations/{hold['id']}", headers=_auth_header(attacker["access_token"])).status_code
        == 403
    )
    assert (
        client.post(
            f"/reservations/{hold['id']}/confirm",
            headers={**_auth_header(attacker["access_token"]), "Idempotency-Key": "hijack-1"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/reservations/{hold['id']}/cancel",
            headers=_auth_header(attacker["access_token"]),
        ).status_code
        == 403
    )

    # Owner can still confirm legitimately afterwards.
    ok_confirm = client.post(
        f"/reservations/{hold['id']}/confirm",
        headers={**_auth_header(owner["access_token"]), "Idempotency-Key": "hijack-1"},
    )
    assert ok_confirm.status_code == 200
    assert ok_confirm.json()["status"] == "CONFIRMED"


def test_g5_exact_inventory_reconciliation_across_lifecycle(
    client: TestClient,
    db_session: Session,
) -> None:
    """G5: total_seats == available + held + confirmed holds at every lifecycle transition."""
    organiser = _register_user(client, "org_g5@example.com", "Org G5", role="organiser")
    u1 = _register_user(client, "u1_g5@example.com", "U1")
    u2 = _register_user(client, "u2_g5@example.com", "U2")
    u3 = _register_user(client, "u3_g5@example.com", "U3")
    trip = _create_sample_trip(client, organiser["access_token"], total_seats=10)

    def _assert_reconciled(expected_avail: int, expected_held: int, expected_confirmed: int) -> None:
        rec = client.get(f"/trips/{trip['id']}/reconcile")
        assert rec.status_code == 200
        data = rec.json()
        assert data["is_reconciled"] is True
        assert data["total_seats"] == 10
        assert data["available_seats"] == expected_avail
        assert data["held_seats"] == expected_held
        assert data["confirmed_seats"] == expected_confirmed

    # 1. U1 holds 3 and confirms.
    h1 = client.post(
        "/reservations/hold",
        headers=_auth_header(u1["access_token"]),
        json={"trip_id": trip["id"], "quantity": 3},
    ).json()
    _assert_reconciled(7, 3, 0)

    c1 = client.post(
        f"/reservations/{h1['id']}/confirm",
        headers={**_auth_header(u1["access_token"]), "Idempotency-Key": "g5-c1"},
    )
    assert c1.status_code == 200
    _assert_reconciled(7, 0, 3)

    # 2. U2 holds 4, then expires via DB timestamp.
    h2 = client.post(
        "/reservations/hold",
        headers=_auth_header(u2["access_token"]),
        json={"trip_id": trip["id"], "quantity": 4},
    ).json()
    _assert_reconciled(3, 4, 3)

    db_session.execute(
        update(Reservation)
        .where(Reservation.id == h2["id"])
        .values(expires_at=func.now() - text("INTERVAL '5 seconds'"))
    )
    db_session.commit()
    _assert_reconciled(7, 0, 3)

    # Cancelling an already-expired hold must fail and must NOT double-restore seats.
    cancel_expired = client.post(
        f"/reservations/{h2['id']}/cancel",
        headers=_auth_header(u2["access_token"]),
    )
    assert cancel_expired.status_code == 409
    _assert_reconciled(7, 0, 3)

    # 3. U3 holds 2 and cancels.
    h3 = client.post(
        "/reservations/hold",
        headers=_auth_header(u3["access_token"]),
        json={"trip_id": trip["id"], "quantity": 2},
    ).json()
    _assert_reconciled(5, 2, 3)

    cancel_h3 = client.post(
        f"/reservations/{h3['id']}/cancel",
        headers=_auth_header(u3["access_token"]),
    )
    assert cancel_h3.status_code == 200
    assert cancel_h3.json()["status"] == "CANCELLED"
    _assert_reconciled(7, 0, 3)

    # 4. U1 cancels confirmed reservation; double-cancel is rejected without restoring seats twice.
    cancel_c1 = client.post(
        f"/reservations/{h1['id']}/cancel",
        headers=_auth_header(u1["access_token"]),
    )
    assert cancel_c1.status_code == 200
    _assert_reconciled(10, 0, 0)

    double_cancel = client.post(
        f"/reservations/{h1['id']}/cancel",
        headers=_auth_header(u1["access_token"]),
    )
    assert double_cancel.status_code == 409
    _assert_reconciled(10, 0, 0)
