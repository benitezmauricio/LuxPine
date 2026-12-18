from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Story, StoryScene
from .schemas import StoryCreate


def insert_story(session: Session, payload: StoryCreate, story_id: UUID | None = None) -> Story:
    # El llamador mantiene el bloqueo de escrituras durante la transacción.
    tree_slot = 1
    for slot in session.scalars(select(Story.tree_slot).order_by(Story.tree_slot)):
        if slot != tree_slot:
            break
        tree_slot += 1

    story = Story(
        id=story_id,
        tree_slot=tree_slot,
        **payload.model_dump(exclude={"scenes", "language"}),
        scenes=[
            StoryScene(scene_order=order, **scene.model_dump())
            for order, scene in enumerate(payload.scenes, start=1)
        ],
    )
    session.add(story)
    session.flush()
    return story
