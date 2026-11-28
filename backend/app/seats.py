
from fastapi import HTTPException
from sqlalchemy import select, update

from app.models import Reservation, SeatAssignment


def release(db, reservation_id):
    db.execute(
        update(SeatAssignment)
        .where(SeatAssignment.reservation_id == reservation_id)
        .values(active=False)
    )


def numbers(db, reservation_id):
    return list(
        db.scalars(
            select(SeatAssignment.seat_number)
            .where(SeatAssignment.reservation_id == reservation_id)
            .order_by(SeatAssignment.seat_number)
        )
    )


def inventory(db, trip):
    # Caller must hold the trip row lock.
    # Assign seat numbers to legacy active bookings.

    db.flush()

    active = list(
        db.scalars(
            select(Reservation)
            .where(
                Reservation.trip_id == trip.id,
                Reservation.status.in_(["HELD", "CONFIRMED"])
            )
            .order_by(Reservation.id)
        )
    )

    rows = db.execute(
        select(
            SeatAssignment.seat_number,
            SeatAssignment.reservation_id
        ).where(
            SeatAssignment.trip_id == trip.id,
            SeatAssignment.active.is_(True)
        )
    ).all()

    occupied = {n: rid for n, rid in rows}
    states = {r.id: r.status for r in active}

    if any(
        rid not in states or n < 1 or n > trip.total_seats
        for n, rid in rows
    ):
        raise HTTPException(
            500,
            "Inventory error: Invalid active seat assignment"
        )

    free = iter(
        n for n in range(1, trip.total_seats + 1)
        if n not in occupied
    )

    for r in active:
        assigned = sum(
            rid == r.id for rid in occupied.values()
        )

        if assigned not in (0, r.quantity):
            raise HTTPException(
                500,
                "Inventory error: Reservation seat assignment mismatch"
            )

        if not assigned:
            for _ in range(r.quantity):
                n = next(free, None)

                if n is None:
                    raise HTTPException(
                        500,
                        "Inventory error: Insufficient free seat numbers"
                    )

                db.add(
                    SeatAssignment(
                        trip_id=trip.id,
                        reservation_id=r.id,
                        seat_number=n,
                        active=True
                    )
                )

                occupied[n] = r.id

    if trip.total_seats - len(occupied) != trip.available_seats:
        raise HTTPException(
            500,
            "Inventory error: Available seat count mismatch"
        )

    db.flush()

    return {
        n: states[rid]
        for n, rid in occupied.items()
    }
