from uuid import UUID

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .database import DatabaseNotConfigured, get_engine, lock_story_writes
from .migrate import migrate_story_columns
from .models import Base, Story
from .schemas import SceneDraft, StoryCreate
from .stories import insert_story


DEMO_STORIES = (
    (
        "ee344d23-9725-4309-b6df-6607de8b14f1",
        StoryCreate(
            title="El zorrito y la estrella de Purmamarca",
            author_name="LuxPine",
            ornament_color="#FFD166",
            theme="amistad",
            weather="noche despejada",
            palette=["#FFD166", "#16304F", "#DC744F"],
            character="un zorrito de la Quebrada",
            scenes=[
                SceneDraft(
                    narrative_text="Un zorrito vio caer la estrella que guiaba a las familias hacia el pesebre.",
                    visual_cue="Quebrada al anochecer con una estrella fugaz",
                    mood="asombro",
                ),
                SceneDraft(
                    narrative_text="Con ayuda de una vizcacha, siguió las chispas hasta un cardón en flor.",
                    visual_cue="Cardón iluminado a la orilla del sendero",
                    mood="curiosidad",
                ),
                SceneDraft(
                    narrative_text="Juntos devolvieron la estrella al cielo y el pueblo encendió sus faroles.",
                    visual_cue="Pueblo con faroles y una estrella dorada",
                    mood="alegría",
                ),
            ],
        ),
    ),
    (
        "81d13fc6-2cd8-41ca-8d1b-5c5feefd8526",
        StoryCreate(
            title="Una bufanda para diciembre",
            author_name="LuxPine",
            ornament_color="#D94964",
            theme="generosidad",
            weather="viento frío",
            palette=["#D94964", "#F8E8D5", "#395C68"],
            character="una tejedora llamada Inés",
            scenes=[
                SceneDraft(
                    narrative_text="En Nochebuena, Inés encontró un gorrión temblando bajo el alero.",
                    visual_cue="Tejado entre ráfagas de viento",
                    mood="preocupación",
                ),
                SceneDraft(
                    narrative_text="Destejió una punta de su bufanda y armó un nido con lana de colores.",
                    visual_cue="Manos que acomodan hebras rojas y blancas",
                    mood="ternura",
                ),
                SceneDraft(
                    narrative_text="El gorrión cantó al amanecer y los vecinos salieron a terminar juntos la bufanda.",
                    visual_cue="Vecinos tejiendo alrededor de una mesa",
                    mood="gratitud",
                ),
            ],
        ),
    ),
    (
        "58d50131-d9fe-47b2-9894-2afaa16b0b4b",
        StoryCreate(
            title="El tambor de las luciérnagas",
            author_name="LuxPine",
            ornament_color="#78C6A3",
            theme="comunidad",
            weather="llovizna de verano",
            palette=["#78C6A3", "#193C3E", "#FFCB77"],
            character="un niño llamado Tomás",
            scenes=[
                SceneDraft(
                    narrative_text="La lluvia apagó las luces del sendero y Tomás no encontraba el camino a la fiesta.",
                    visual_cue="Sendero mojado y luces apagadas",
                    mood="incertidumbre",
                ),
                SceneDraft(
                    narrative_text="Tomás tocó su tambor y, con cada golpe suave, una luciérnaga encendió su luz.",
                    visual_cue="Luciérnagas al ritmo del tambor",
                    mood="descubrimiento",
                ),
                SceneDraft(
                    narrative_text="Las familias siguieron la música hasta el árbol y compartieron pan dulce bajo el alero.",
                    visual_cue="Árbol de Navidad junto a una galería iluminada",
                    mood="celebración",
                ),
            ],
        ),
    ),
)


def seed_demo_stories() -> int:
    inserted = 0
    with Session(get_engine()) as session, session.begin():
        lock_story_writes(session)
        Base.metadata.create_all(session.connection())
        migrate_story_columns(session.connection())
        for raw_id, payload in DEMO_STORIES:
            story_id = UUID(raw_id)
            if session.get(Story, story_id) is None:
                insert_story(session, payload, story_id)
                inserted += 1
    return inserted


if __name__ == "__main__":
    try:
        print(f"Cuentos iniciales agregados: {seed_demo_stories()}.")
    except (DatabaseNotConfigured, SQLAlchemyError):
        raise SystemExit("No se pudo inicializar PostgreSQL. Revisá la conexión y los permisos de esquema.") from None
