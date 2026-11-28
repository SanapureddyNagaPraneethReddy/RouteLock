from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app import auth, booking
from app.database import get_db, init_db, ping_db
from app.models import User
from app.schemas import (
    HoldCreateRequest,
    ReservationResponse,
    TokenResponse,
    TripCreateRequest,
    TripReconciliationResponse,
    TripResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv("ROUTELOCK_TESTING") != "1":
        init_db()
    yield


app = FastAPI(
    title="RouteLock API",
    description="Concurrency-safe quantity-based trip seat reservation API",
    version="0.1.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    """Verify API and PostgreSQL database connectivity."""
    try:
        ping_db(db)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        ) from exc
    return {"status": "ok", "database": "connected"}


@app.post(
    "/auth/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["auth"],
)
def register(payload: UserRegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Register a customer or organiser account and return a JWT."""
    user, token = auth.register_user(db, payload)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@app.post("/auth/login", response_model=TokenResponse, tags=["auth"])
def login(payload: UserLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Authenticate an existing account and return a JWT."""
    user, token = auth.authenticate_user(db, payload)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@app.get("/auth/me", response_model=UserResponse, tags=["auth"])
def me(current_user: User = Depends(auth.get_current_user)) -> UserResponse:
    """Return the authenticated user's profile."""
    return UserResponse.model_validate(current_user)


@app.post(
    "/trips",
    response_model=TripResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["trips"],
)
def create_trip(
    payload: TripCreateRequest,
    organiser: User = Depends(auth.require_organiser),
    db: Session = Depends(get_db),
) -> TripResponse:
    """Create a new trip (organiser role required)."""
    return booking.create_trip(db, organiser, payload)


@app.get("/trips", response_model=list[TripResponse], tags=["trips"])
def list_trips(db: Session = Depends(get_db)) -> list[TripResponse]:
    """List all trips with live seat availability after reconciling expired holds."""
    return booking.list_trips_with_availability(db)


@app.get("/trips/{trip_id}", response_model=TripResponse, tags=["trips"])
def get_trip(trip_id: int, db: Session = Depends(get_db)) -> TripResponse:
    """Get live seat availability for a specific trip."""
    return booking.get_trip_with_availability(db, trip_id)


@app.get(
    "/trips/{trip_id}/reconcile",
    response_model=TripReconciliationResponse,
    tags=["trips"],
)
def reconcile_trip(trip_id: int, db: Session = Depends(get_db)) -> TripReconciliationResponse:
    """Reconcile expired holds and report exact seat inventory conservation (G5)."""
    return booking.get_trip_reconciliation(db, trip_id)


@app.post(
    "/reservations/hold",
    response_model=ReservationResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["reservations"],
)
def hold_seats(
    payload: HoldCreateRequest,
    current_user: User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
) -> ReservationResponse:
    """Place a 120-second transactional hold on a quantity of seats (G1, G2)."""
    return booking.create_hold(db, current_user, payload)


@app.post(
    "/reservations/{reservation_id}/confirm",
    response_model=ReservationResponse,
    tags=["reservations"],
)
def confirm_reservation(
    reservation_id: int,
    idempotency_key: str = Header(default="", alias="Idempotency-Key"),
    current_user: User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
) -> JSONResponse:
    """Confirm a held reservation idempotently (G2, G3, G4, G5)."""
    status_code, body = booking.confirm_reservation(
        db=db,
        user=current_user,
        reservation_id=reservation_id,
        idempotency_key=idempotency_key,
    )
    return JSONResponse(status_code=status_code, content=body)


@app.post(
    "/reservations/{reservation_id}/cancel",
    response_model=ReservationResponse,
    tags=["reservations"],
)
def cancel_reservation(
    reservation_id: int,
    current_user: User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
) -> ReservationResponse:
    """Cancel an owned held or confirmed reservation and restore seats (G4, G5)."""
    return booking.cancel_reservation(db, current_user, reservation_id)


@app.get(
    "/reservations/me",
    response_model=list[ReservationResponse],
    tags=["reservations"],
)
def my_bookings(
    current_user: User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
) -> list[ReservationResponse]:
    """List bookings owned by the authenticated user."""
    return booking.list_user_reservations(db, current_user)


@app.get(
    "/reservations/{reservation_id}",
    response_model=ReservationResponse,
    tags=["reservations"],
)
def get_reservation(
    reservation_id: int,
    current_user: User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
) -> ReservationResponse:
    """Fetch a single booking owned by the authenticated user (G4)."""
    return booking.get_user_reservation(db, current_user, reservation_id)
