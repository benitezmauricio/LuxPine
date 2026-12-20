from datetime import datetime
from typing import Annotated, Literal
from unicodedata import category
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

StorySource = Literal["WEB", "ASI_ONE"]
StoryLanguage = Literal["es", "en"]
StoryTone = Literal["magical", "funny", "nostalgic", "adventure"]
StoryAudience = Literal["kids", "adults"]
ShortLabel = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Color = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
THEME_SPELLINGS = {
    "comdia": "comedia",
    "aventra": "aventura",
    "magico": "mágico",
    "magica": "mágica",
    "satira": "sátira",
    "nostalgico": "nostálgico",
    "nostalgica": "nostálgica",
}


def strip_theme_end(text: str) -> str:
    while text and category(text[-1]).startswith("P"):
        text = text[:-1].rstrip()
    return text


def normalize_theme(value: object, language: object) -> object:
    if value is not None and not isinstance(value, str):
        return value
    words = [
        THEME_SPELLINGS.get(word.casefold(), word)
        for word in strip_theme_end(" ".join((value or "").split())).split()[:3]
    ]
    while words:
        candidate = strip_theme_end(" ".join(words))
        candidate = candidate[:1].upper() + candidate[1:]
        if len(candidate) <= 28:
            if candidate:
                return candidate
            break
        words.pop()
    return "Christmas" if language == "en" else "Navidad"


class SceneText(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)

    narrative_text: str = Field(min_length=1, max_length=1200)
    visual_cue: str = Field(min_length=1, max_length=240)


class SceneDraft(SceneText):
    image_prompt: str | None = Field(default=None, min_length=1, max_length=1000)


class StoryDraft(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=160)
    ornament_color: Color
    theme: ShortLabel
    palette: list[Color] = Field(min_length=1, max_length=6)
    character: str = Field(min_length=1, max_length=160)
    scenes: list[SceneDraft] = Field(min_length=3, max_length=3)


class StoryCreate(StoryDraft):
    author_name: str | None = Field(default=None, min_length=1, max_length=100)
    prompt_seed: str | None = Field(default=None, min_length=1, max_length=1200)
    source: StorySource = "WEB"
    language: StoryLanguage = "es"
    audience: StoryAudience = "kids"

    @field_validator("audience", mode="before")
    @classmethod
    def default_audience(cls, value: object) -> object:
        return "kids" if value is None else value

    @model_validator(mode="before")
    @classmethod
    def short_theme(cls, data: object) -> object:
        if isinstance(data, dict):
            return {**data, "theme": normalize_theme(data.get("theme"), data.get("language"))}
        return data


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
    theme_hint: str | None = Field(default=None, min_length=1, max_length=28)
    tone: StoryTone | None = None
    audience: StoryAudience | None = None

    @model_validator(mode="before")
    @classmethod
    def short_theme_hint(cls, data: object) -> object:
        if isinstance(data, dict) and isinstance(hint := data.get("theme_hint"), str) and hint.strip():
            return {**data, "theme_hint": normalize_theme(hint, data.get("language"))}
        return data


class StorySuggestion(StoryDraft):
    generation_mode: Literal["llm", "nebius", "demo"]
    illustrations_enabled: bool = False


class StoryTranslationRequest(BaseModel):
    language: StoryLanguage


class StoryTranslation(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=160)
    theme: ShortLabel
    scenes: list[SceneText] = Field(min_length=3, max_length=3)


class StoryDetail(StorySummary, StoryDraft):
    created_at: datetime
    language: StoryLanguage | None = None
    translations: dict[StoryLanguage, StoryTranslation] | None = None
    scenes: list[StorySceneRead] = Field(min_length=3, max_length=3)
