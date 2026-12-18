from sqlalchemy import Connection, text

from .database import get_engine


def migrate_story_columns(connection: Connection) -> None:
    connection.execute(text(
        "ALTER TABLE stories "
        "ADD COLUMN IF NOT EXISTS language VARCHAR(2), "
        "ADD COLUMN IF NOT EXISTS audience VARCHAR(6), "
        "ADD COLUMN IF NOT EXISTS translations JSONB"
    ))
    connection.execute(text(
        "ALTER TABLE story_scenes "
        "ADD COLUMN IF NOT EXISTS image_prompt TEXT, "
        "ADD COLUMN IF NOT EXISTS image_url TEXT"
    ))


if __name__ == "__main__":
    with get_engine().begin() as connection:
        migrate_story_columns(connection)
