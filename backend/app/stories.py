import re
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Story, StoryScene
from .schemas import StoryCreate, StoryLanguage


def story_language(story: Story) -> StoryLanguage:
    if story.language in ("es", "en"):
        return story.language
    # Older stories did not persist the language. Compare common words across the full story.
    words = set(re.findall(r"[^\W\d_]+", " ".join(
        [story.title, *(scene.narrative_text for scene in story.scenes)]
    ).lower()))
    english = words & {"the", "and", "was", "were", "with", "they", "their", "of", "then", "into", "from", "she", "he"}
    spanish = words & {"el", "la", "los", "las", "que", "con", "una", "del", "sus", "para", "era", "por", "desde"}
    return "en" if len(english) > len(spanish) else "es"


def insert_story(
    session: Session, payload: StoryCreate, story_id: UUID | None = None,
    *, image_urls: list[str | None] | None = None,
) -> Story:
    # El llamador mantiene el bloqueo de escrituras durante la transacción.
    tree_slot = 1
    for slot in session.scalars(select(Story.tree_slot).order_by(Story.tree_slot)):
        if slot != tree_slot:
            break
        tree_slot += 1

    story = Story(
        id=story_id,
        tree_slot=tree_slot,
        **payload.model_dump(exclude={"scenes"}),
        scenes=[
            StoryScene(
                scene_order=order,
                image_url=image_urls[order - 1] if image_urls is not None else None,
                **scene.model_dump(),
            )
            for order, scene in enumerate(payload.scenes, start=1)
        ],
    )
    session.add(story)
    session.flush()
    return story
