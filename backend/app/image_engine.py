import asyncio
from urllib.parse import urlsplit

import httpx

from .config import get_settings

IMAGE_STYLE = (
    "Christmas storybook illustration, hand-painted textures, cinematic warm winter light, "
    "no lettering, signage, captions, logos, or watermarks."
)
IMAGE_DEADLINE = 12


def image_generation_enabled() -> bool:
    settings = get_settings()
    return bool(
        settings.image_provider.strip().lower() == "openai"
        and settings.image_base_url.strip()
        and settings.image_model.strip()
    )


def durable_image_url(value: object) -> str | None:
    if not isinstance(value, str) or len(value) > 2048:
        return None
    try:
        url = urlsplit(value)
        if url.scheme == "https" and url.hostname and not (url.username or url.password):
            return value
    except ValueError:
        pass
    return None


async def _generate_scene_images(prompts: list[str | None], results: list[str | None]) -> None:
    settings = get_settings()
    key = settings.image_api_key.get_secret_value().strip() if settings.image_api_key else ""
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    endpoint = settings.image_base_url.strip().rstrip("/") + "/images/generations"
    async with httpx.AsyncClient(timeout=IMAGE_DEADLINE, follow_redirects=False) as client:
        async def generate(index: int, prompt: str) -> None:
            try:
                response = await client.post(endpoint, headers=headers, json={
                    "model": settings.image_model.strip(),
                    "prompt": f"{IMAGE_STYLE}\n{prompt}",
                    "n": 1,
                })
                response.raise_for_status()
                results[index] = durable_image_url(response.json()["data"][0]["url"])
            except (httpx.HTTPError, httpx.InvalidURL, ValueError, KeyError, IndexError, TypeError):
                # Credentials, provider bodies and signed URLs should never reach logs.
                return

        try:
            async with asyncio.timeout(IMAGE_DEADLINE):
                async with asyncio.TaskGroup() as tasks:
                    submitted = set()
                    for index, prompt in enumerate(prompts):
                        if prompt and prompt not in submitted:
                            submitted.add(prompt)
                            tasks.create_task(generate(index, prompt))
        except TimeoutError:
            pass


def generate_scene_images(prompts: list[str | None]) -> list[str | None]:
    """Generate in parallel from a synchronous worker, retaining successful results."""
    results: list[str | None] = [None] * len(prompts)
    if any(prompts) and image_generation_enabled():
        asyncio.run(_generate_scene_images(prompts, results))
    return [value if value not in results[:index] else None for index, value in enumerate(results)]
