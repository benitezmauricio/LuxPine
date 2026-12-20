import io
import json
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
from urllib.error import URLError
from uuid import UUID

from backend import agent
from backend.app.schemas import StoryCreate, StoryDetail, StorySuggestion, StorySuggestionRequest


STORY_ID = UUID("7a41f564-149e-42e0-9a62-80d73af3fbae")


class LanguageTests(TestCase):
    def test_language_selection(self):
        cases = {
            "Escribí un cuento en inglés sobre un árbol": "en",
            "Escribí un cuento in English": "en",
            "Write a story in Spanish about Santa": "es",
            "Create a Christmas story en español": "es",
            "Write a story about snow. A little pingüino helps.": "es",
            "Crea una historia sobre un farol de navidad": "es",
            "Write a story about the Christmas tree": "en",
            "LuxPine": "es",
        }
        for idea, expected in cases.items():
            with self.subTest(idea=idea):
                self.assertEqual(agent.detect_language(idea), expected)

    def test_audience_and_tone_terms(self):
        for idea, expected in {
            "Para adultos, con humor": ("adults", "funny"),
            "Una historia CÓMICA para niños": ("kids", "funny"),
            "Melancólica, for adults": ("adults", "nostalgic"),
            "Make it magical for kids": ("kids", "magical"),
            "Una historia nostálgica": ("kids", "nostalgic"),
            "Una historia sin indicaciones": ("kids", None),
        }.items():
            with self.subTest(idea=idea):
                self.assertEqual(agent.detect_story_preferences(idea), expected)


class ChatTests(IsolatedAsyncioTestCase):
    async def check_chat(self, text, idea, language, title, heading, narratives, *, audience="kids", tone=None, theme=None):
        draft = StorySuggestion(
            title=title,
            ornament_color="#A14536",
            theme="Aventura sentimental con matices de sátira",
            palette=["#A14536"],
            character="zorro",
            scenes=[
                {"narrative_text": narrative, "visual_cue": "Village"}
                for narrative in narratives
            ],
            generation_mode="llm",
        )
        calls = []

        def api_response(request, *, timeout):
            payload = json.loads(request.data)
            calls.append(request.full_url)
            if request.full_url.endswith("/suggest"):
                validated = StorySuggestionRequest.model_validate(payload)
                self.assertEqual((validated.idea, validated.language, validated.mode), (idea, language, "complete"))
                self.assertEqual((validated.audience, validated.tone), (audience, tone))
                self.assertEqual(validated.theme_hint, theme)
                response = draft
            else:
                validated = StoryCreate.model_validate(payload)
                self.assertEqual((validated.prompt_seed, validated.source, validated.language), (idea, "ASI_ONE", language))
                self.assertEqual(validated.audience, audience)
                self.assertEqual(payload["theme"], theme or "Aventura sentimental con")
                self.assertEqual(payload["audience"], audience)
                response = StoryDetail.model_validate({
                    **validated.model_dump(),
                    "id": STORY_ID,
                    "tree_slot": 1,
                    "created_at": "2026-01-01T00:00:00Z",
                    "scenes": [
                        {"scene_order": index, **validated.scenes[index - 1].model_dump()}
                        for index in (3, 1, 2)
                    ],
                })
            return io.BytesIO(response.model_dump_json().encode("utf-8"))

        ctx = SimpleNamespace(send=AsyncMock())
        message = agent.ChatMessage(content=[agent.TextContent(type="text", text=text)])
        with (
            patch.object(agent, "os", SimpleNamespace(getenv={}.get)),
            patch.object(agent, "track_shipmas_user") as track,
            patch.object(agent.urllib.request, "urlopen", side_effect=api_response),
        ):
            await agent.handle_message(ctx, "test-sender", message)
            track.assert_called_once_with("test-sender")

        self.assertEqual(calls, [
            agent.LOCAL_API_URL + "/api/v1/stories/suggest",
            agent.LOCAL_API_URL + "/api/v1/stories",
        ])
        ack, message = [call.args[1] for call in ctx.send.await_args_list]
        self.assertIsInstance(ack, agent.ChatAcknowledgement)
        self.assertIsInstance(message.content[-1], agent.EndSessionContent)
        expected_scenes = [f"{heading} {index}\n\n{scene}" for index, scene in enumerate(narratives, 1)]
        self.assertEqual(message.content[0].text, "\n\n".join([
            title, *expected_scenes, f"https://luxpine.vercel.app/?story={STORY_ID}",
        ]))

    async def test_english_story_and_initial_mentions(self):
        idea = "Write a story about snow and a fox meeting @Luz."
        await self.check_chat(
            "  @luxpine-agent @agent1qabc " + idea,
            idea, "en", "The Fox in the Snow", "Scene",
            ["The fox went out. Snow covered the path.", "It found a lantern.", "It returned home."],
        )

    async def test_spanish_story(self):
        idea = "Escribí un cuento sobre un zorro en la nieve."
        await self.check_chat(
            idea, idea, "es", "El zorro en la nieve", "Escena",
            ["El zorro salió. La nieve cubría el sendero.", "Encontró un farol.", "Volvió a casa."],
        )

    async def test_long_adult_adventure_requested_in_english(self):
        idea = (
            "Crea una historia en ingles. "
            + "Un vecino lleva un mapa del pueblo y busca el farol perdido. " * 11
            + "Esta historia es para grandes y tematica aventura."
        )
        self.assertGreater(len(idea), 600)
        await self.check_chat(
            "@luxpine-agent " + idea, idea, "en", "The Lost Map", "Scene",
            ["The neighbor finds a map.", "He crosses a frozen river.", "He finds the lantern."],
            audience="adults", tone="adventure", theme="Aventura",
        )

    async def test_explicit_comedy_overrides_suggested_theme_on_save(self):
        idea = 'Quiero una historia para adultos. Tema: «comdia».'
        await self.check_chat(
            idea, idea, "es", "El vecino y el farol", "Escena",
            ["El vecino vio el farol.", "La mecha se apagó.", "Una vecina encontró un fósforo."],
            audience="adults", theme="Comedia",
        )

    def test_explicit_theme_extraction_distinguishes_requests_from_premises(self):
        for idea, theme in (
            ("aventura", "aventura"),
            ("Una historia de comedia sobre el tren", "comedia"),
            ("Temática: aventura para grandes", "aventura"),
            ("Temática de aventura espacial", "aventura espacial"),
            ("Theme: \"Holiday comedy\" in English", "Holiday comedy"),
            ("Take a fox to a theme park", None),
            ("Inventá una historia sobre una comedia perdida", None),
        ):
            with self.subTest(idea=idea):
                self.assertEqual(agent.explicit_theme(idea), theme)

    async def test_api_error_keeps_existing_reply(self):
        ctx = SimpleNamespace(send=AsyncMock())
        message = agent.ChatMessage(content=[agent.TextContent(type="text", text="Write a Christmas story.")])

        with patch.object(agent, "track_shipmas_user"), patch.object(agent, "post_to_api", side_effect=URLError("offline")):
            await agent.handle_message(ctx, "test-sender", message)

        self.assertEqual(ctx.send.await_args.args[1].content[0].text,
                         "No pude guardar el cuento en el árbol. Volvé a intentar en un momento.")
