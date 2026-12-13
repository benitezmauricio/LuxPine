from collections.abc import Iterator
from functools import lru_cache

from fastapi import HTTPException
from sqlalchemy import URL, create_engine, make_url, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from .config import get_settings


class DatabaseNotConfigured(RuntimeError):
    pass


def postgres_url(value: str) -> URL:
    url = make_url(value)
    if url.drivername in {"postgres", "postgresql"}:
        url = url.set(drivername="postgresql+psycopg")
    if url.drivername != "postgresql+psycopg":
        raise DatabaseNotConfigured("La conexión requiere PostgreSQL con psycopg.")
    return url


@lru_cache
def get_engine() -> Engine:
    configured_url = get_settings().database_url
    if configured_url is None or not configured_url.get_secret_value().strip():
        raise DatabaseNotConfigured("Configurá la conexión a PostgreSQL.")
    return create_engine(
        postgres_url(configured_url.get_secret_value()),
        pool_pre_ping=True,
        connect_args={"connect_timeout": 5},
        hide_parameters=True,
    )


def get_session() -> Iterator[Session]:
    try:
        engine = get_engine()
    except DatabaseNotConfigured:
        raise HTTPException(status_code=503, detail="PostgreSQL no disponible.") from None
    with Session(engine) as session:
        yield session


def lock_story_writes(session: Session) -> None:
    # Compartido por el seed y la API para serializar la asignación de posiciones.
    session.execute(text("SELECT pg_advisory_xact_lock(421738613)"))
