import argparse
from uuid import UUID

from openai import OpenAIError
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .database import get_engine
from .image_engine import generate_scene_images, image_generation_enabled
from .models import Story
from .schemas import StoryDetail
from .story_engine import StoryProviderUnavailable, describe_story_images


def regenerate(story_id: UUID) -> int:
    if not image_generation_enabled():
        raise SystemExit("Configurá primero el proveedor de ilustraciones.")
    with Session(get_engine()) as session, session.begin():
        story = session.scalar(
            select(Story).where(Story.id == story_id).options(selectinload(Story.scenes)).with_for_update()
        )
        if story is None:
            raise SystemExit("No se encontró el cuento.")
        detail = StoryDetail.model_validate(story)
        prompts = [scene.image_prompt for scene in detail.scenes]
        if len({prompt for prompt in prompts if prompt}) != 3:
            try:
                prompts = describe_story_images(detail)
            except (StoryProviderUnavailable, OpenAIError, ValidationError):
                raise SystemExit("No se pudieron generar los prompts de las escenas.") from None
        images = generate_scene_images(prompts)
        existing = {scene.image_url for scene in story.scenes if scene.image_url}
        updated = 0
        for scene, prompt, url in zip(story.scenes, prompts, images, strict=True):
            scene.image_prompt = prompt
            if url and (url == scene.image_url or url not in existing):
                scene.image_url = url
                updated += 1
        return updated


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Regenera las ilustraciones de un cuento existente.")
    parser.add_argument("story_id", type=UUID)
    print(f"Escenas ilustradas: {regenerate(parser.parse_args().story_id)} de 3.")
