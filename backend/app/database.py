from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BACKEND_DIR / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=False)

JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))
HOLD_TTL_SECONDS = int(os.getenv("HOLD_TTL_SECONDS", "120"))


class Base(DeclarativeBase):
    """Declarative base for all RouteLock SQLAlchemy models."""


def normalize_database_url(raw_url: str | None) -> str:
    """Normalize PostgreSQL URLs to use the psycopg3 driver."""
    if not raw_url:
        raise RuntimeError(
            "DATABASE_URL is not set. Configure backend/.env before starting the backend."
        )
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    if url.startswith("postgresql+psycopg://"):
        return url
    raise RuntimeError(
        "DATABASE_URL must be a valid PostgreSQL connection string (postgresql:// or postgresql+psycopg://)."
    )


def get_jwt_secret() -> str:
    """Return the configured JWT signing secret or fail fast if unset/placeholder."""
    secret = (os.getenv("JWT_SECRET") or "").strip()
    if not secret or secret.startswith("PASTE_") or secret.startswith("YOUR_") or "replace-with" in secret:
        raise RuntimeError("JWT_SECRET is not configured with a valid secret.")
    return secret


def build_engine(database_url: str, schema: str | None = "public") -> Engine:
    """Create a SQLAlchemy engine tuned for PostgreSQL / Neon."""
    normalized = normalize_database_url(database_url)
    eng = create_engine(
        normalized,
        pool_pre_ping=True,
        pool_recycle=300,
        future=True,
    )
    if schema:
        @event.listens_for(eng, "connect")
        def _set_connect_search_path(dbapi_connection, _connection_record) -> None:
            with dbapi_connection.cursor() as cur:
                cur.execute(f'SET search_path TO "{schema}"')
            dbapi_connection.commit()

        @event.listens_for(eng, "begin")
        def _set_tx_search_path(conn) -> None:
            conn.execute(text(f'SET LOCAL search_path TO "{schema}"'))
    return eng


def _try_init_default_engine() -> tuple[Engine | None, sessionmaker[Session] | None]:
    raw_url = os.getenv("DATABASE_URL")
    try:
        eng = build_engine(raw_url)
    except RuntimeError:
        return None, None
    factory = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    return eng, factory


engine, SessionLocal = _try_init_default_engine()


def get_session_factory() -> sessionmaker[Session]:
    """Return the configured SessionLocal factory, initializing or raising clearly if invalid."""
    global engine, SessionLocal
    if SessionLocal is None:
        eng = build_engine(os.getenv("DATABASE_URL"))
        engine = eng
        SessionLocal = sessionmaker(
            bind=eng, autoflush=False, autocommit=False, expire_on_commit=False
        )
    return SessionLocal


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a transactional database session."""
    factory = get_session_factory()
    db = factory()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables if they do not exist yet."""
    # Import models so metadata is populated before create_all.
    from app import models  # noqa: F401

    get_session_factory()
    assert engine is not None
    Base.metadata.create_all(bind=engine)


def ping_db(db: Session) -> bool:
    """Execute a lightweight query to verify live database connectivity."""
    db.execute(text("SELECT 1"))
    return True
