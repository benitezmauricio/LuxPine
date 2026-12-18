from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

StorySource = Literal["WEB", "ASI_ONE"]
StoryLanguage = Literal["es", "en"]
StoryTone = Literal["magical", "funny", "nostalgic", "adventure"]
StoryAudience = Literal["kids", "adults"]
ShortLabel = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Color = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class SceneText(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)

    narrative_text: str = Field(min_length=1, max_length=1200)
    visual_cue: str = Field(min_length=1, max_length=240)
    mood: str = Field(min_length=1, max_length=80)


class SceneDraft(SceneText):
    image_prompt: str | None = Field(default=None, min_length=1, max_length=1000)


class StoryDraft(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=160)
    ornament_color: Color
    theme: ShortLabel
    weather: ShortLabel
    palette: list[Color] = Field(min_length=1, max_length=6)
    character: str = Field(min_length=1, max_length=160)
    scenes: list[SceneDraft] = Field(min_length=3, max_length=3)


class StoryCreate(StoryDraft):
    author_name: str | None = Field(default=None, min_length=1, max_length=100)
    prompt_seed: str | None = Field(default=None, min_length=1, max_length=1200)
    source: StorySource = "WEB"
    language: StoryLanguage = "es"
    audience: StoryAudience | None = None


class StorySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    author_name: str | None
    ornament_color: Color
    tree_slot: int
    source: StorySource
    audience: StoryAudience | None = None
    translated_titles: dict[StoryLanguage, str] = Field(default_factory=dict)


class StorySceneRead(SceneDraft):
    scene_order: int
    image_url: str | None = None


class StorySuggestionRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    idea: str = Field(min_length=1, max_length=1200)
    mode: Literal["twist", "complete"]
    language: StoryLanguage = "es"
    title_hint: str | None = Field(default=None, min_length=1, max_length=160)
    tone: StoryTone | None = None
    audience: StoryAudience | None = None


class StorySuggestion(StoryDraft):
    generation_mode: Literal["llm", "nebius", "demo"]
    illustrations_enabled: bool = False


class StoryTranslationRequest(BaseModel):
    language: StoryLanguage


class StoryTranslation(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=160)
    theme: ShortLabel
    weather: ShortLabel
    scenes: list[SceneText] = Field(min_length=3, max_length=3)


class StoryDetail(StorySummary, StoryDraft):
    created_at: datetime
    language: StoryLanguage | None = None
    translations: dict[StoryLanguage, StoryTranslation] | None = None
    scenes: list[StorySceneRead] = Field(min_length=3, max_length=3)
