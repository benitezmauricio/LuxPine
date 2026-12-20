from sqlalchemy import Connection, inspect, text

from .database import get_engine
from .models import Base


STORY_COLUMNS = {
    "stories": {"language": "VARCHAR(2)", "audience": "VARCHAR(6)", "translations": "JSONB"},
    "story_scenes": {"image_prompt": "TEXT", "image_url": "TEXT"},
}


def migrate_story_columns(connection: Connection) -> None:
    schema = inspect(connection)
    for table, columns in STORY_COLUMNS.items():
        existing = {column["name"] for column in schema.get_columns(table)}
        additions = [f"ADD COLUMN IF NOT EXISTS {name} {sql_type}" for name, sql_type in columns.items()
                     if name not in existing]
        if additions:
            connection.execute(text(f"ALTER TABLE {table} " + ", ".join(additions)))
        if table == "stories" and "weather" in existing:
            connection.execute(text("ALTER TABLE stories DROP COLUMN IF EXISTS weather"))
        if table == "story_scenes" and "mood" in existing:
            connection.execute(text("ALTER TABLE story_scenes DROP COLUMN IF EXISTS mood"))
    connection.execute(text("UPDATE stories SET audience = 'kids' WHERE audience IS NULL"))


def initialize_story_schema(connection: Connection) -> None:
    connection.execute(text("SET LOCAL lock_timeout = '1500ms'"))
    connection.execute(text("SET LOCAL statement_timeout = '5s'"))
    # Serialize metadata creation when multiple API instances start against a new database.
    connection.execute(text("SELECT pg_advisory_xact_lock(421738614)"))
    Base.metadata.create_all(connection)
    migrate_story_columns(connection)


def initialize_database_schema() -> None:
    with get_engine().begin() as connection:
        initialize_story_schema(connection)


if __name__ == "__main__":
    initialize_database_schema()
