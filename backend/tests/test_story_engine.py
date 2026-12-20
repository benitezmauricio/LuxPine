import json
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

import httpx
from openai import APIStatusError
from pydantic import SecretStr

from backend.app import story_engine
from backend.app.schemas import StoryCreate, StoryDetail, StorySuggestionRequest


class StoryEngineTests(TestCase):
    def setUp(self):
        self.request = StorySuggestionRequest(
            idea="A neighbor finds a map. " * 28 + "He follows it to a lantern.",
            mode="complete", language="en", audience="adults", tone="adventure",
        )

    def test_demo_keeps_long_premise_and_shortens_at_word_boundary(self):
        short = story_engine.demo_story(self.request)
        self.assertIn(self.request.idea, short.scenes[0].narrative_text)
        self.assertEqual(short.theme, "Adventure")

        idea = "a snow-covered lantern " * 42 + "at the end"
        long = story_engine.demo_story(self.request.model_copy(update={"idea": idea}))
        excerpt = long.scenes[0].narrative_text.split("idea: ")[1].removesuffix(".")
        self.assertTrue(excerpt.endswith("…"))
        self.assertLessEqual(len(excerpt), 800)
        self.assertTrue(idea.startswith(excerpt[:-1] + " "))

    def test_invalid_optional_art_does_not_force_demo(self):
        payload = story_engine.demo_story(self.request).model_dump()
        payload["scenes"][0]["image_prompt"] = "x" * 1001
        with patch.object(story_engine, "complete_json", return_value=(json.dumps(payload), "llm")) as provider:
            draft = story_engine.suggest_story(self.request)

        self.assertEqual(draft.generation_mode, "llm")
        self.assertEqual(len(draft.scenes), 3)
        self.assertIsNone(draft.scenes[0].image_prompt)
        self.assertGreater(provider.call_args.kwargs["max_tokens"], 2200)
        self.assertEqual(json.loads(provider.call_args.args[1])["idea"], self.request.idea)

    def test_generated_theme_is_short(self):
        payload = story_engine.demo_story(self.request).model_dump()
        payload["theme"] = "  Winter   holiday mystery full of secrets… "
        with patch.object(story_engine, "complete_json", return_value=(json.dumps(payload), "llm")):
            draft = story_engine.suggest_story(self.request)
        self.assertEqual(draft.theme, "Winter holiday mystery")

    def test_story_prompt_keeps_the_concept_central_and_budgets_full_scenes(self):
        for language, hint in (("es", "Religioso"), ("en", "Religious")):
            with self.subTest(language=language):
                request = StorySuggestionRequest(
                    idea="En la plaza del barrio que está junto a la iglesia se reunían pesebres para adorar al niño Dios.",
                    title_hint="La noche mágica del pesebre en la plaza",
                    theme_hint=hint, language=language, mode="complete",
                )
                draft = story_engine.demo_story(request)
                self.assertEqual(draft.theme, hint)
                for scene in draft.scenes:
                    self.assertTrue(50 <= len(scene.narrative_text.split()) <= 75)
                with patch.object(story_engine, "complete_json", return_value=(draft.model_dump_json(), "llm")) as provider:
                    reply = story_engine.suggest_story(request)
                prompt, user_json = provider.call_args.args
                self.assertIn("50 a 75 palabras en tres a cinco oraciones", prompt)
                self.assertIn("núcleo emocional, cultural o temático", prompt)
                self.assertIn("figuras inanimadas del pesebre", prompt)
                self.assertIn("moralejas genéricas", prompt)
                self.assertIn("inglés" if language == "en" else "español", prompt)
                self.assertNotRegex(prompt, r"\b(?:weather|mood)\b")
                self.assertEqual(json.loads(user_json)["theme_hint"], hint)
                self.assertEqual(provider.call_args.kwargs["max_tokens"], 4600)
                self.assertEqual(reply.title, request.title_hint)
                self.assertEqual(reply.scenes, draft.scenes)
                self.assertEqual(reply.generation_mode, "llm")

    def test_narration_removes_repeated_connectors_without_flattening_emphasis(self):
        request = self.request.model_copy(update={"language": "es"})
        payload = story_engine.demo_story(request).model_dump()
        payload["scenes"][0]["narrative_text"] = "Era muy muy tarde y además y además la puerta seguía abierta."
        payload["scenes"][1]["narrative_text"] = "Entonces entonces sonó una campana."
        with patch.object(story_engine, "complete_json", return_value=(json.dumps(payload), "llm")):
            draft = story_engine.suggest_story(request)
        self.assertEqual(draft.scenes[0].narrative_text, "Era muy muy tarde y además la puerta seguía abierta.")
        self.assertEqual(draft.scenes[1].narrative_text, "Entonces sonó una campana.")

    def test_explicit_title_and_theme_override_provider_and_fallback(self):
        request = self.request.model_copy(update={
            "title_hint": "La brújula verde", "theme_hint": "Winter mystery", "tone": None,
        })
        payload = story_engine.demo_story(self.request).model_dump()
        for response in ((json.dumps(payload), "llm"), story_engine.StoryProviderUnavailable()):
            with self.subTest(response=type(response).__name__):
                provider = patch.object(story_engine, "complete_json", side_effect=response) if isinstance(
                    response, Exception
                ) else patch.object(story_engine, "complete_json", return_value=response)
                with provider:
                    draft = story_engine.suggest_story(request)
                self.assertEqual(draft.title, "La brújula verde")
                self.assertEqual(draft.theme, "Winter mystery")

    def test_explicit_theme_is_cleaned_without_expanding_the_label(self):
        payload = story_engine.demo_story(self.request).model_dump()
        payload["theme"] = "Christmas adventure"
        for raw, expected in (
            ("comedia", "Comedia"),
            ("aventura", "Aventura"),
            ("comdia", "Comedia"),
            ("aventra", "Aventura"),
            ("magico", "Mágico"),
            ("  aventura   de barrio y misterio… ", "Aventura de barrio"),
            ("viaje extraordinariamente largo", "Viaje extraordinariamente"),
            ("comedia navideña", "Comedia navideña"),
            ("Holiday mystery", "Holiday mystery"),
        ):
            with self.subTest(theme=raw), patch.object(
                story_engine, "complete_json", return_value=(json.dumps(payload), "llm"),
            ):
                request = StorySuggestionRequest.model_validate({
                    **self.request.model_dump(), "theme_hint": raw,
                })
                draft = story_engine.suggest_story(request)
                self.assertEqual(draft.theme, expected)
                self.assertEqual(StoryCreate.model_validate({**draft.model_dump(), "theme": raw}).theme, expected)

    def test_unspecified_theme_uses_short_prompt_and_local_genres(self):
        for language, expected in (("es", "Comedia"), ("en", "Comedy")):
            request = self.request.model_copy(update={"language": language, "tone": "funny"})
            with self.subTest(language=language), patch.object(
                story_engine, "complete_json", side_effect=story_engine.StoryProviderUnavailable,
            ) as provider:
                draft = story_engine.suggest_story(request)
                prompt = provider.call_args.args[0]
                self.assertIn("una a tres palabras", prompt)
                self.assertIn("máximo de 28 caracteres", prompt)
                self.assertIn("evitá palabras redundantes como navideña, navideño, Navidad, Christmas, holiday", prompt)
                self.assertEqual(draft.theme, expected)

    def test_image_regeneration_uses_story_and_scene_context(self):
        draft = story_engine.demo_story(self.request)
        story = StoryDetail.model_validate({
            **draft.model_dump(), "id": "7a41f564-149e-42e0-9a62-80d73af3fbae",
            "created_at": "2026-12-01T00:00:00Z", "author_name": None, "tree_slot": 1, "source": "WEB",
            "scenes": [dict(scene.model_dump(), scene_order=i) for i, scene in enumerate(draft.scenes, 1)],
        })
        prompts = [" Lantern in the square ", "A bell in the tower", "A star above the village"]
        with patch.object(story_engine, "complete_json", return_value=(json.dumps({"prompts": prompts}), "llm")) as provider:
            result = story_engine.describe_story_images(story)
        self.assertEqual(result, [prompt.strip() for prompt in prompts])
        context = json.loads(provider.call_args.args[1])
        self.assertEqual(context["character"], story.character)
        self.assertEqual(context["palette"], story.palette)
        self.assertEqual(context["scenes"], [
            {"narrative_text": scene.narrative_text, "visual_cue": scene.visual_cue} for scene in story.scenes
        ])

    def test_failure_logs_distinguish_http_json_validation_and_missing_key(self):
        bad_scenes = story_engine.demo_story(self.request).model_dump()
        bad_scenes["scenes"] = bad_scenes["scenes"][:2]
        response = httpx.Response(429, request=httpx.Request("POST", "https://example.test"))
        cases = [
            (APIStatusError("fake sensitive provider response", response=response, body=None), "status=429"),
            (("broken JSON", "llm"), "reason=invalid_json"),
            ((json.dumps(bad_scenes), "llm"), "scenes:too_short"),
            (story_engine.StoryProviderUnavailable(), "reason=missing_provider_key"),
        ]
        for result, expected in cases:
            with self.subTest(expected=expected), self.assertLogs(story_engine.logger, level="WARNING") as logs:
                if isinstance(result, Exception):
                    provider = patch.object(story_engine, "complete_json", side_effect=result)
                else:
                    provider = patch.object(story_engine, "complete_json", return_value=result)
                with provider:
                    draft = story_engine.suggest_story(self.request)
                self.assertEqual(draft.generation_mode, "demo")
                self.assertIn(expected, logs.output[-1])
                self.assertNotIn("fake sensitive provider response", logs.output[-1])
                self.assertNotIn(self.request.idea, logs.output[-1])

    def test_provider_token_limit_is_reported_before_json_validation(self):
        settings = SimpleNamespace(llm_api_key=SecretStr("fake-test-key"), llm_base_url="https://example.test",
                                   llm_model="test-model", nebius_api_key=None, nebius_model="")
        with patch.object(story_engine, "get_settings", return_value=settings), patch.object(story_engine, "OpenAI") as sdk:
            sdk.return_value.__enter__.return_value.chat.completions.create.return_value = SimpleNamespace(
                choices=[SimpleNamespace(finish_reason="length", message=SimpleNamespace(content='{"title":'))]
            )
            with self.assertLogs(story_engine.logger, level="WARNING") as logs:
                draft = story_engine.suggest_story(self.request)
        self.assertEqual(draft.generation_mode, "demo")
        self.assertIn("reason=token_limit", logs.output[-1])
