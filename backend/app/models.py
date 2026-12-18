from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Story(Base):
    __tablename__ = "stories"
    __table_args__ = (
        CheckConstraint("source IN ('WEB', 'ASI_ONE')", name="stories_source"),
        CheckConstraint("tree_slot > 0", name="stories_positive_slot"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    title: Mapped[str] = mapped_column(String(160))
    author_name: Mapped[str | None] = mapped_column(String(100))
    prompt_seed: Mapped[str | None] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(7))
    language: Mapped[str | None] = mapped_column(String(2))
    audience: Mapped[str | None] = mapped_column(String(6))
    translations: Mapped[dict | None] = mapped_column(JSONB)
    ornament_color: Mapped[str] = mapped_column(String(40))
    tree_slot: Mapped[int] = mapped_column(unique=True)
    theme: Mapped[str] = mapped_column(String(100))
    weather: Mapped[str] = mapped_column(String(100))
    palette: Mapped[list[str]] = mapped_column(ARRAY(String(40)))
    character: Mapped[str] = mapped_column(String(160))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    scenes: Mapped[list["StoryScene"]] = relationship(
        back_populates="story",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="StoryScene.scene_order",
    )


class StoryScene(Base):
    __tablename__ = "story_scenes"
    __table_args__ = (
        CheckConstraint("scene_order BETWEEN 1 AND 3", name="story_scenes_valid_order"),
        UniqueConstraint("story_id", "scene_order", name="story_scenes_unique_order"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    story_id: Mapped[UUID] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"))
    scene_order: Mapped[int]
    narrative_text: Mapped[str] = mapped_column(Text)
    visual_cue: Mapped[str] = mapped_column(String(240))
    mood: Mapped[str] = mapped_column(String(80))
    image_prompt: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(Text)
    story: Mapped[Story] = relationship(back_populates="scenes")
