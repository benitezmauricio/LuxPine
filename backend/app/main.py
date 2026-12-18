from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from openai import OpenAIError
from pydantic import BaseModel, ValidationError
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from .config import get_settings
from .database import DatabaseNotConfigured, get_engine, get_session, lock_story_writes
from .image_engine import generate_scene_images, image_generation_enabled
from .models import Story
from .schemas import (
    StoryCreate, StoryDetail, StorySuggestion, StorySuggestionRequest, StorySummary,
    StoryTranslation, StoryTranslationRequest,
)
from .stories import insert_story, story_language
from .story_engine import StoryProviderUnavailable, suggest_story, translate_story

app = FastAPI(title="LuxPine API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

DatabaseSession = Annotated[Session, Depends(get_session)]


class HealthResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    database: Literal["connected", "unavailable"]


@app.exception_handler(SQLAlchemyError)
def database_error(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": "PostgreSQL no disponible."})


@app.get("/api/v1/health", responses={503: {"model": HealthResponse}})
def health(response: Response) -> HealthResponse:
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1"))
        return HealthResponse(status="ok", database="connected")
    except (DatabaseNotConfigured, SQLAlchemyError):
        response.status_code = 503
        return HealthResponse(status="unavailable", database="unavailable")


@app.get("/api/v1/stories")
def list_stories(session: DatabaseSession) -> list[StorySummary]:
    translated_titles = func.jsonb_strip_nulls(func.jsonb_build_object(
        "es", Story.translations["es"]["title"].astext,
        "en", Story.translations["en"]["title"].astext,
    )).label("translated_titles")
    stories = session.execute(select(
        Story.id, Story.title, Story.author_name, Story.ornament_color, Story.tree_slot, Story.source, Story.audience,
        translated_titles,
    ).order_by(Story.tree_slot)).mappings()
    return [StorySummary.model_validate(story) for story in stories]


@app.post("/api/v1/stories/suggest")
def suggest(payload: StorySuggestionRequest) -> StorySuggestion:
    return suggest_story(payload).model_copy(update={"illustrations_enabled": image_generation_enabled()})


@app.get("/api/v1/stories/{story_id}")
def get_story(story_id: UUID, session: DatabaseSession) -> StoryDetail:
    story = session.get(Story, story_id, options=[selectinload(Story.scenes)])
    if story is None:
        raise HTTPException(status_code=404, detail="Cuento no encontrado.")
    return StoryDetail.model_validate(story).model_copy(update={"language": story_language(story)})


@app.post("/api/v1/stories/{story_id}/translations")
def get_or_translate_story(story_id: UUID, payload: StoryTranslationRequest, session: DatabaseSession) -> StoryTranslation:
    with session.begin():
        # Serialize concurrent requests for the same story so they share a single translation.
        story = session.scalar(
            select(Story).where(Story.id == story_id).options(selectinload(Story.scenes)).with_for_update()
        )
        if story is None:
            raise HTTPException(status_code=404, detail="Story not found.")
        if payload.language == story_language(story):
            return StoryTranslation.model_validate(story, from_attributes=True)
        cached = story.translations or {}
        if payload.language in cached:
            return StoryTranslation.model_validate(cached[payload.language])
        try:
            translated = translate_story(StoryDetail.model_validate(story), payload.language)
        except StoryProviderUnavailable:
            raise HTTPException(status_code=503, detail="Translation provider unavailable.") from None
        except (OpenAIError, ValidationError):
            raise HTTPException(status_code=502, detail="Translation failed.") from None
        story.translations = {**cached, payload.language: translated.model_dump(mode="json")}
        return translated


@app.post("/api/v1/stories", status_code=201)
def create_story(payload: StoryCreate, session: DatabaseSession) -> StoryDetail:
    images = generate_scene_images([scene.image_prompt for scene in payload.scenes])
    with session.begin():
        lock_story_writes(session)
        story = insert_story(session, payload, image_urls=images)
        return StoryDetail.model_validate(story)
