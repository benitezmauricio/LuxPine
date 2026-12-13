from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from .config import get_settings
from .database import DatabaseNotConfigured, get_engine, get_session, lock_story_writes
from .models import Story
from .schemas import StoryCreate, StoryDetail, StorySuggestion, StorySuggestionRequest, StorySummary
from .stories import insert_story
from .story_engine import suggest_story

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
    stories = session.scalars(select(Story).order_by(Story.tree_slot))
    return [StorySummary.model_validate(story) for story in stories]


@app.post("/api/v1/stories/suggest")
def suggest(payload: StorySuggestionRequest) -> StorySuggestion:
    return suggest_story(payload)


@app.get("/api/v1/stories/{story_id}")
def get_story(story_id: UUID, session: DatabaseSession) -> StoryDetail:
    story = session.get(Story, story_id, options=[selectinload(Story.scenes)])
    if story is None:
        raise HTTPException(status_code=404, detail="Cuento no encontrado.")
    return StoryDetail.model_validate(story)


@app.post("/api/v1/stories", status_code=201)
def create_story(payload: StoryCreate, session: DatabaseSession) -> StoryDetail:
    with session.begin():
        lock_story_writes(session)
        story = insert_story(session, payload)
        return StoryDetail.model_validate(story)
