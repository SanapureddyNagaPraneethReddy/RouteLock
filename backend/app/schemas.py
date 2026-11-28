from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import ReservationStatus, UserRole


class UserRegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.CUSTOMER


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TripCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    origin: str = Field(min_length=1, max_length=120)
    destination: str = Field(min_length=1, max_length=120)
    departure_time: datetime
    price_cents: int = Field(ge=0)
    total_seats: int = Field(gt=0, le=100000)


class TripResponse(BaseModel):
    seat_map: dict[int, str] = Field(default_factory=dict)
    model_config = ConfigDict(from_attributes=True)

    id: int
    organiser_id: int
    title: str
    origin: str
    destination: str
    departure_time: datetime
    price_cents: int
    total_seats: int
    available_seats: int
    held_seats: int = 0
    confirmed_seats: int = 0
    created_at: datetime
    updated_at: datetime


class TripReconciliationResponse(BaseModel):
    trip_id: int
    total_seats: int
    available_seats: int
    held_seats: int
    confirmed_seats: int
    expired_seats: int
    cancelled_seats: int
    is_reconciled: bool


class HoldCreateRequest(BaseModel):
    seat_numbers: list[int] | None = Field(default=None, max_length=100000)
    trip_id: int = Field(gt=0)
    quantity: int = Field(gt=0, le=100000)


class TripSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    origin: str
    destination: str
    departure_time: datetime
    price_cents: int


class ReservationResponse(BaseModel):
    seat_numbers: list[int] = Field(default_factory=list)
    model_config = ConfigDict(from_attributes=True)

    id: int
    trip_id: int
    user_id: int
    quantity: int
    status: ReservationStatus
    expires_at: datetime | None
    confirmed_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime
    trip: TripSummary | None = None
