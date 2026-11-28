from __future__ import annotations

import os
from collections.abc import Generator

os.environ["ROUTELOCK_TESTING"] = "1"

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401
from app.database import Base, get_db, normalize_database_url
from app.main import app

TEST_SCHEMA = "routelock_test"


def _get_test_database_url() -> str:
    raw = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    return normalize_database_url(raw)


@pytest.fixture(scope="session")
def test_engine():
    """Create an isolated PostgreSQL schema for tests via schema_translate_map.

    Avoids session-level `SET search_path` so PgBouncer pooled connections
    never retain a stale test schema for production/development traffic.
    """
    sa_url = _get_test_database_url()
    pg_url = sa_url.replace("postgresql+psycopg://", "postgresql://")

    with psycopg.connect(pg_url, connect_timeout=10) as conn:
        with conn.cursor() as cur:
            cur.execute(f'DROP SCHEMA IF EXISTS "{TEST_SCHEMA}" CASCADE')
            cur.execute(f'CREATE SCHEMA "{TEST_SCHEMA}"')
        conn.commit()

    engine = create_engine(
        sa_url,
        pool_pre_ping=True,
        pool_size=12,
        max_overflow=12,
        execution_options={"schema_translate_map": {None: TEST_SCHEMA}},
        future=True,
    )

    Base.metadata.create_all(bind=engine)
    try:
        yield engine
    finally:
        engine.dispose()
        with psycopg.connect(pg_url, connect_timeout=10) as conn:
            with conn.cursor() as cur:
                cur.execute(f'DROP SCHEMA IF EXISTS "{TEST_SCHEMA}" CASCADE')
            conn.commit()


@pytest.fixture(scope="session")
def session_factory(test_engine) -> sessionmaker[Session]:
    return sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)


@pytest.fixture(autouse=True)
def clean_test_tables(test_engine) -> Generator[None, None, None]:
    """Truncate only isolated test-schema tables before each test."""
    with test_engine.begin() as conn:
        conn.execute(
            text(
                f'TRUNCATE TABLE '
                f'"{TEST_SCHEMA}".idempotency_records, '
                f'"{TEST_SCHEMA}".reservations, '
                f'"{TEST_SCHEMA}".trips, '
                f'"{TEST_SCHEMA}".users '
                f'RESTART IDENTITY CASCADE'
            )
        )
    yield


@pytest.fixture()
def db_session(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(session_factory: sessionmaker[Session]) -> Generator[TestClient, None, None]:
    def _override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
