from __future__ import annotations

import hashlib
from datetime import datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, joinedload

from app.database import HOLD_TTL_SECONDS
from app import seats
from app.models import SeatAssignment
from app.models import IdempotencyRecord, Reservation, ReservationStatus, Trip, User, UserRole
from app.schemas import (
    HoldCreateRequest,
    ReservationResponse,
    TripCreateRequest,
    TripReconciliationResponse,
    TripResponse,
    TripSummary,
)


def _db_now(db: Session) -> datetime:
    """Return the current transaction timestamp directly from PostgreSQL."""
    return db.execute(select(func.now())).scalar_one()


def _db_now_and_expiry(db: Session, ttl_seconds: int) -> tuple[datetime, datetime]:
    """Compute current DB timestamp and hold expiration timestamp inside PostgreSQL."""
    row = db.execute(
        text("SELECT NOW(), NOW() + make_interval(secs => :ttl)"),
        {"ttl": ttl_seconds},
    ).one()
    return row[0], row[1]


def _expire_holds_for_locked_trip(db: Session, trip: Trip) -> int:
    """Expire stale HELD reservations for a trip whose row lock is already held.

    Consistent lock hierarchy: caller MUST already hold FOR UPDATE on `trip`,
    and this helper locks matching `reservations` rows ordered by `id ASC`.
    """
    expired_holds = (
        db.execute(
            select(Reservation)
            .where(
                Reservation.trip_id == trip.id,
                Reservation.status == ReservationStatus.HELD.value,
                Reservation.expires_at.is_not(None),
                Reservation.expires_at <= func.now(),
            )
            .order_by(Reservation.id.asc())
            .with_for_update()
        )
        .scalars()
        .all()
    )

    released_seats = 0
    for hold in expired_holds:
        hold.status = ReservationStatus.EXPIRED.value
        seats.release(db, hold.id)
        released_seats += hold.quantity

    if released_seats > 0:
        trip.available_seats += released_seats

    return released_seats


def reconcile_expired_holds(db: Session, trip_ids: list[int] | None = None) -> int:
    """Expire stale holds across targeted (or all) trips using consistent lock ordering."""
    stmt = (
        select(Reservation.trip_id)
        .where(
            Reservation.status == ReservationStatus.HELD.value,
            Reservation.expires_at.is_not(None),
            Reservation.expires_at <= func.now(),
        )
        .distinct()
        .order_by(Reservation.trip_id.asc())
    )
    if trip_ids is not None:
        if not trip_ids:
            return 0
        stmt = stmt.where(Reservation.trip_id.in_(trip_ids))

    stale_trip_ids = db.execute(stmt).scalars().all()
    if not stale_trip_ids:
        return 0

    # Lock trips in ascending ID order before locking their reservations.
    locked_trips = (
        db.execute(
            select(Trip)
            .where(Trip.id.in_(stale_trip_ids))
            .order_by(Trip.id.asc())
            .with_for_update()
        )
        .scalars()
        .all()
    )
    total_released = 0
    for trip in locked_trips:
        total_released += _expire_holds_for_locked_trip(db, trip)
    db.commit()
    return total_released


def _serialize_reservation(db: Session, reservation: Reservation, trip: Trip) -> dict[str, Any]:
    """Serialize a reservation with trip summary into JSON-safe dict."""
    model = ReservationResponse(
        id=reservation.id,
        trip_id=reservation.trip_id,
        user_id=reservation.user_id,
        quantity=reservation.quantity,
        seat_numbers=seats.numbers(db, reservation.id),
        status=ReservationStatus(reservation.status),
        expires_at=reservation.expires_at,
        confirmed_at=reservation.confirmed_at,
        cancelled_at=reservation.cancelled_at,
        created_at=reservation.created_at,
        updated_at=reservation.updated_at,
        trip=TripSummary.model_validate(trip),
    )
    return model.model_dump(mode="json")


def _trip_status_counts(db: Session, trip_ids: list[int]) -> dict[int, dict[str, int]]:
    """Aggregate seat quantities per status for the requested trips."""
    if not trip_ids:
        return {}
    rows = db.execute(
        select(
            Reservation.trip_id,
            Reservation.status,
            func.coalesce(func.sum(Reservation.quantity), 0),
        )
        .where(Reservation.trip_id.in_(trip_ids))
        .group_by(Reservation.trip_id, Reservation.status)
    ).all()
    counts: dict[int, dict[str, int]] = {tid: {} for tid in trip_ids}
    for tid, res_status, qty_sum in rows:
        counts.setdefault(tid, {})[res_status] = int(qty_sum)
    return counts


def create_trip(db: Session, organiser: User, payload: TripCreateRequest) -> TripResponse:
    """Create a new trip for an organiser with available_seats == total_seats."""
    if organiser.role != UserRole.ORGANISER.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organiser privileges are required to create trips",
        )

    trip = Trip(
        organiser_id=organiser.id,
        title=payload.title.strip(),
        origin=payload.origin.strip(),
        destination=payload.destination.strip(),
        departure_time=payload.departure_time,
        price_cents=payload.price_cents,
        total_seats=payload.total_seats,
        available_seats=payload.total_seats,
    )
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return TripResponse(
        id=trip.id,
        organiser_id=trip.organiser_id,
        title=trip.title,
        origin=trip.origin,
        destination=trip.destination,
        departure_time=trip.departure_time,
        price_cents=trip.price_cents,
        total_seats=trip.total_seats,
        available_seats=trip.available_seats,
        held_seats=0,
        confirmed_seats=0,
        created_at=trip.created_at,
        updated_at=trip.updated_at,
    )


def list_trips_with_availability(db: Session) -> list[TripResponse]:
    """Reconcile expired holds and return all trips with live seat availability."""
    reconcile_expired_holds(db)
    trips = db.execute(select(Trip).order_by(Trip.departure_time.asc(), Trip.id.asc())).scalars().all()
    counts = _trip_status_counts(db, [t.id for t in trips])
    result: list[TripResponse] = []
    for trip in trips:
        trip_counts = counts.get(trip.id, {})
        result.append(
            TripResponse(
                id=trip.id,
                organiser_id=trip.organiser_id,
                title=trip.title,
                origin=trip.origin,
                destination=trip.destination,
                departure_time=trip.departure_time,
                price_cents=trip.price_cents,
                total_seats=trip.total_seats,
                available_seats=trip.available_seats,
                held_seats=trip_counts.get(ReservationStatus.HELD.value, 0),
                confirmed_seats=trip_counts.get(ReservationStatus.CONFIRMED.value, 0),
                created_at=trip.created_at,
                updated_at=trip.updated_at,
            )
        )
    return result


def get_trip_with_availability(db: Session, trip_id: int) -> TripResponse:
    """Reconcile expired holds for a trip and return its live seat availability."""
    reconcile_expired_holds(db, [trip_id])
    trip = db.execute(select(Trip).where(Trip.id == trip_id).with_for_update()).scalar_one_or_none()
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    _expire_holds_for_locked_trip(db, trip)
    seat_map = seats.inventory(db, trip)
    counts = _trip_status_counts(db, [trip_id]).get(trip_id, {})
    db.commit()
    return TripResponse(
        seat_map=seat_map,
        id=trip.id,
        organiser_id=trip.organiser_id,
        title=trip.title,
        origin=trip.origin,
        destination=trip.destination,
        departure_time=trip.departure_time,
        price_cents=trip.price_cents,
        total_seats=trip.total_seats,
        available_seats=trip.available_seats,
        held_seats=counts.get(ReservationStatus.HELD.value, 0),
        confirmed_seats=counts.get(ReservationStatus.CONFIRMED.value, 0),
        created_at=trip.created_at,
        updated_at=trip.updated_at,
    )


def get_trip_reconciliation(db: Session, trip_id: int) -> TripReconciliationResponse:
    """Lock the trip, reconcile expired holds, and verify exact inventory conservation (G5)."""
    trip = db.execute(select(Trip).where(Trip.id == trip_id).with_for_update()).scalar_one_or_none()
    if trip is None:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")

    _expire_holds_for_locked_trip(db, trip)
    db.flush()
    counts = _trip_status_counts(db, [trip_id]).get(trip_id, {})
    db.commit()

    held = counts.get(ReservationStatus.HELD.value, 0)
    confirmed = counts.get(ReservationStatus.CONFIRMED.value, 0)
    expired = counts.get(ReservationStatus.EXPIRED.value, 0)
    cancelled = counts.get(ReservationStatus.CANCELLED.value, 0)
    is_reconciled = (trip.available_seats + held + confirmed) == trip.total_seats

    return TripReconciliationResponse(
        trip_id=trip.id,
        total_seats=trip.total_seats,
        available_seats=trip.available_seats,
        held_seats=held,
        confirmed_seats=confirmed,
        expired_seats=expired,
        cancelled_seats=cancelled,
        is_reconciled=is_reconciled,
    )


def create_hold(
    db: Session,
    user: User,
    payload: HoldCreateRequest,
    hold_ttl_seconds: int = HOLD_TTL_SECONDS,
) -> ReservationResponse:
    """Atomically lock the trip row, expire stale holds, and reserve seats (G1, G2)."""
    trip = (
        db.execute(select(Trip).where(Trip.id == payload.trip_id).with_for_update())
        .scalar_one_or_none()
    )
    if trip is None:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")

    released = _expire_holds_for_locked_trip(db, trip)

    if trip.available_seats < payload.quantity:
        if released > 0:
            db.commit()
        else:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Insufficient seats available (requested {payload.quantity}, available {trip.available_seats})",
        )

    occupied = seats.inventory(db, trip)
    chosen = payload.seat_numbers
    if chosen is None:
        chosen = [n for n in range(1, trip.total_seats + 1) if n not in occupied][:payload.quantity]
    if len(chosen) != payload.quantity or len(set(chosen)) != len(chosen) or any(n < 1 or n > trip.total_seats for n in chosen):
        db.rollback()
        raise HTTPException(422, "Invalid seat selection")
    if any(n in occupied for n in chosen):
        db.commit()
        raise HTTPException(409, "Selected seat is no longer available")
    trip.available_seats -= payload.quantity
    _, expires_at = _db_now_and_expiry(db, hold_ttl_seconds)

    reservation = Reservation(
        trip_id=trip.id,
        user_id=user.id,
        quantity=payload.quantity,
        status=ReservationStatus.HELD.value,
        expires_at=expires_at,
    )
    db.add(reservation)
    db.flush()
    for n in chosen:
        db.add(SeatAssignment(trip_id=trip.id, reservation_id=reservation.id, seat_number=n, active=True))
    db.commit()
    db.refresh(reservation)
    db.refresh(trip)

    return ReservationResponse(
        id=reservation.id,
        trip_id=reservation.trip_id,
        user_id=reservation.user_id,
        quantity=reservation.quantity,
        seat_numbers=seats.numbers(db, reservation.id),
        status=ReservationStatus(reservation.status),
        expires_at=reservation.expires_at,
        confirmed_at=reservation.confirmed_at,
        cancelled_at=reservation.cancelled_at,
        created_at=reservation.created_at,
        updated_at=reservation.updated_at,
        trip=TripSummary.model_validate(trip),
    )


def confirm_reservation(
    db: Session,
    user: User,
    reservation_id: int,
    idempotency_key: str,
) -> tuple[int, dict[str, Any]]:
    """Confirm a held reservation idempotently with strict lock ordering (G2, G3, G4, G5).

    Lock hierarchy: `idempotency_records` -> `trips` -> `reservations`.
    Concurrent retries with the same `(user_id, idempotency_key)` block on PostgreSQL's
    `ON CONFLICT` check until the winning transaction commits, then return its stored response.
    """
    clean_key = idempotency_key.strip()
    if not clean_key or len(clean_key) > 128:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Idempotency-Key header must be between 1 and 128 characters",
        )

    # Server-side ownership validation (G4) prior to claiming an idempotency slot.
    pre = db.execute(
        select(Reservation.id, Reservation.trip_id, Reservation.user_id).where(
            Reservation.id == reservation_id
        )
    ).one_or_none()
    if pre is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation not found")
    if pre.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to confirm this reservation",
        )

    request_hash = hashlib.sha256(f"confirm:{reservation_id}:{user.id}".encode()).hexdigest()

    inserted_id = db.execute(
        pg_insert(IdempotencyRecord)
        .values(
            user_id=user.id,
            idempotency_key=clean_key,
            reservation_id=reservation_id,
            request_hash=request_hash,
            response_status=None,
            response_body=None,
        )
        .on_conflict_do_nothing(index_elements=["user_id", "idempotency_key"])
        .returning(IdempotencyRecord.id)
    ).scalar_one_or_none()

    if inserted_id is None:
        # Another transaction already committed this (user_id, idempotency_key).
        existing = db.execute(
            select(IdempotencyRecord).where(
                IdempotencyRecord.user_id == user.id,
                IdempotencyRecord.idempotency_key == clean_key,
            )
        ).scalar_one()
        if existing.request_hash != request_hash:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Idempotency-Key was already used for a different reservation",
            )
        stored_status = existing.response_status or status.HTTP_500_INTERNAL_SERVER_ERROR
        stored_body = existing.response_body or {"detail": "Incomplete idempotency record"}
        db.rollback()
        return stored_status, stored_body

    # Winner branch: acquire locks strictly in global order trips -> reservations.
    trip = db.execute(
        select(Trip).where(Trip.id == pre.trip_id).with_for_update()
    ).scalar_one()

    _expire_holds_for_locked_trip(db, trip)

    reservation = db.execute(
        select(Reservation).where(Reservation.id == reservation_id).with_for_update()
    ).scalar_one()

    record = db.get(IdempotencyRecord, inserted_id)
    assert record is not None

    if reservation.status == ReservationStatus.HELD.value:
        reservation.status = ReservationStatus.CONFIRMED.value
        reservation.confirmed_at = _db_now(db)
        reservation.expires_at = None
        db.flush()
        db.refresh(reservation)
        response_status = status.HTTP_200_OK
        response_body = _serialize_reservation(db, reservation, trip)
    elif reservation.status == ReservationStatus.EXPIRED.value:
        response_status = status.HTTP_409_CONFLICT
        response_body = {"detail": "Reservation hold has expired"}
    elif reservation.status == ReservationStatus.CANCELLED.value:
        response_status = status.HTTP_409_CONFLICT
        response_body = {"detail": "Reservation has been cancelled"}
    else:
        response_status = status.HTTP_409_CONFLICT
        response_body = {"detail": "Reservation is already confirmed"}

    record.response_status = response_status
    record.response_body = response_body
    db.commit()
    return response_status, response_body


def cancel_reservation(db: Session, user: User, reservation_id: int) -> ReservationResponse:
    """Cancel a held or confirmed reservation with ownership check and seat restoration (G4, G5)."""
    pre = db.execute(
        select(Reservation.id, Reservation.trip_id, Reservation.user_id).where(
            Reservation.id == reservation_id
        )
    ).one_or_none()
    if pre is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation not found")
    if pre.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to cancel this reservation",
        )

    # Consistent lock order: trips -> reservations.
    trip = db.execute(
        select(Trip).where(Trip.id == pre.trip_id).with_for_update()
    ).scalar_one()
    released = _expire_holds_for_locked_trip(db, trip)

    reservation = db.execute(
        select(Reservation).where(Reservation.id == reservation_id).with_for_update()
    ).scalar_one()

    if reservation.status in (
        ReservationStatus.HELD.value,
        ReservationStatus.CONFIRMED.value,
    ):
        reservation.status = ReservationStatus.CANCELLED.value
        seats.release(db, reservation.id)
        reservation.cancelled_at = _db_now(db)
        reservation.expires_at = None
        trip.available_seats += reservation.quantity
        db.commit()
        db.refresh(reservation)
        db.refresh(trip)
        return ReservationResponse(
            id=reservation.id,
            trip_id=reservation.trip_id,
            user_id=reservation.user_id,
            quantity=reservation.quantity,
            seat_numbers=seats.numbers(db, reservation.id),
            status=ReservationStatus(reservation.status),
            expires_at=reservation.expires_at,
            confirmed_at=reservation.confirmed_at,
            cancelled_at=reservation.cancelled_at,
            created_at=reservation.created_at,
            updated_at=reservation.updated_at,
            trip=TripSummary.model_validate(trip),
        )

    if released > 0:
        db.commit()
    else:
        db.rollback()

    if reservation.status == ReservationStatus.EXPIRED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Reservation hold has expired",
        )
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Reservation is already cancelled",
    )


def list_user_reservations(db: Session, user: User) -> list[ReservationResponse]:
    """Return all bookings belonging to the authenticated user after hold reconciliation."""
    held_trip_ids = (
        db.execute(
            select(Reservation.trip_id)
            .where(
                Reservation.user_id == user.id,
                Reservation.status == ReservationStatus.HELD.value,
            )
            .distinct()
        )
        .scalars()
        .all()
    )
    if held_trip_ids:
        reconcile_expired_holds(db, list(held_trip_ids))

    reservations = (
        db.execute(
            select(Reservation)
            .options(joinedload(Reservation.trip))
            .where(Reservation.user_id == user.id)
            .order_by(Reservation.created_at.desc(), Reservation.id.desc())
        )
        .scalars()
        .all()
    )
    return [
        ReservationResponse(
            id=res.id,
            trip_id=res.trip_id,
            user_id=res.user_id,
            quantity=res.quantity,
            seat_numbers=seats.numbers(db, res.id),
            status=ReservationStatus(res.status),
            expires_at=res.expires_at,
            confirmed_at=res.confirmed_at,
            cancelled_at=res.cancelled_at,
            created_at=res.created_at,
            updated_at=res.updated_at,
            trip=TripSummary.model_validate(res.trip),
        )
        for res in reservations
    ]


def get_user_reservation(db: Session, user: User, reservation_id: int) -> ReservationResponse:
    """Return a single booking after server-side ownership validation (G4)."""
    pre = db.execute(
        select(Reservation.id, Reservation.trip_id, Reservation.user_id).where(
            Reservation.id == reservation_id
        )
    ).one_or_none()
    if pre is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation not found")
    if pre.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view this reservation",
        )

    reconcile_expired_holds(db, [pre.trip_id])
    reservation = db.execute(
        select(Reservation)
        .options(joinedload(Reservation.trip))
        .where(Reservation.id == reservation_id)
    ).scalar_one()

    return ReservationResponse(
        id=reservation.id,
        trip_id=reservation.trip_id,
        user_id=reservation.user_id,
        quantity=reservation.quantity,
        seat_numbers=seats.numbers(db, reservation.id),
        status=ReservationStatus(reservation.status),
        expires_at=reservation.expires_at,
        confirmed_at=reservation.confirmed_at,
        cancelled_at=reservation.cancelled_at,
        created_at=reservation.created_at,
        updated_at=reservation.updated_at,
        trip=TripSummary.model_validate(reservation.trip),
    )
