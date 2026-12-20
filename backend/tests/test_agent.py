import io
import json
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
from urllib.error import URLError
from uuid import UUID

from uagents_core.contrib.protocols.chat import MetadataContent
from uagents_core.contrib.protocols.chat.cards import create_card_response_content, extract_card
from uagents_core.types import DeliveryStatus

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
            "Una historia para chicos": ("kids", None),
            "Público: niños. Una historia de adultos aprendiendo a patinar": ("kids", None),
            "Una historia para grandes sobre chicos que patinan": ("adults", None),
            "Dos niños encuentran un farol": (None, None),
            "Melancólica, for adults": ("adults", "nostalgic"),
            "Make it magical for kids": ("kids", "magical"),
            "Una historia nostálgica": (None, "nostalgic"),
            "Una historia sin indicaciones": (None, None),
        }.items():
            with self.subTest(idea=idea):
                self.assertEqual(agent.detect_story_preferences(idea), expected)


class ChatTests(IsolatedAsyncioTestCase):
    def setUp(self):
        state = patch.object(agent, "pending_stories", {})
        state.start()
        self.addCleanup(state.stop)

    async def turn(self, text=None, *, sender="test-sender", content=None, delivery=DeliveryStatus.DELIVERED):
        ctx = SimpleNamespace(send=AsyncMock(return_value=SimpleNamespace(status=delivery)))
        if content is None:
            content = [] if text is None else [agent.TextContent(text=text)]
        incoming = agent.ChatMessage(content=content)
        with patch.object(agent, "track_shipmas_user") as track:
            await agent.handle_message(ctx, sender, incoming)
            track.assert_called_once_with(sender)
        ack, reply = [call.args[1] for call in ctx.send.await_args_list]
        self.assertIsInstance(ack, agent.ChatAcknowledgement)
        self.assertEqual(ack.acknowledged_msg_id, incoming.msg_id)
        return reply

    async def check_chat(self, text, idea, language, title, heading, narratives, *,
                         audience="kids", tone=None, theme=None, choice=None, skip=False, title_hint=None):
        draft = StorySuggestion(
            title="Título alternativo" if title_hint else title,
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
                self.assertEqual((validated.audience, validated.tone), (None if skip else audience, tone))
                if skip:
                    self.assertNotIn("audience", payload)
                self.assertEqual(validated.theme_hint, theme)
                self.assertEqual(validated.title_hint, title_hint)
                response = draft
            else:
                validated = StoryCreate.model_validate(payload)
                self.assertEqual((validated.prompt_seed, validated.source, validated.language), (idea, "ASI_ONE", language))
                self.assertEqual(validated.audience, audience)
                self.assertEqual(validated.title, title)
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

        with (
            patch.object(agent, "os", SimpleNamespace(getenv={}.get)),
            patch.object(agent.urllib.request, "urlopen", side_effect=api_response),
        ):
            message = await self.turn(text)
            if choice is not None:
                self.assertEqual(calls, [])
                self.assertTrue(all(f"{n})" in message.text() for n in (1, 2, 3)))
                self.assertIsInstance(message.content[-1], MetadataContent)
                message = await self.turn(choice)
        self.assertNotIn("test-sender", agent.pending_stories)

        self.assertEqual(calls, [
            agent.LOCAL_API_URL + "/api/v1/stories/suggest",
            agent.LOCAL_API_URL + "/api/v1/stories",
        ])
        self.assertIsInstance(message.content[-1], agent.EndSessionContent)
        expected_scenes = [f"{heading} {index}\n\n{scene}" for index, scene in enumerate(narratives, 1)]
        self.assertEqual(message.content[0].text, "\n\n".join([
            title, *expected_scenes, f"https://luxpine.vercel.app/?story={STORY_ID}",
        ]))

    async def test_english_story_and_initial_mentions(self):
        idea = "Write a story for kids about snow and a fox meeting @Luz."
        await self.check_chat(
            "  @luxpine-agent @agent1qabc " + idea,
            idea, "en", "The Fox in the Snow", "Scene",
            ["The fox went out. Snow covered the path.", "It found a lantern.", "It returned home."],
        )

    async def test_spanish_story(self):
        idea = "Escribí un cuento para chicos sobre un zorro en la nieve."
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
        with patch.object(agent, "post_to_api", side_effect=URLError("offline")):
            reply = await self.turn("Write a Christmas story for kids.")
        self.assertEqual(reply.text(),
                         "No pude guardar el cuento en el árbol. Volvé a intentar en un momento.")

    async def test_empty_or_punctuation_never_calls_api(self):
        with patch.object(agent, "post_to_api") as api:
            for text in (
                None, "", " \n\t ", "?!… 🎄", "@luxpine-agent", "@luxpine-agent: ,?!…",
                "@luxpine-agent, @agent1qabc: ", "123",
            ):
                with self.subTest(text=text):
                    reply = await self.turn(text)
                    self.assertIn("Ejemplo:", reply.text())
                    self.assertIn("Example:", reply.text())
            self.assertEqual(agent.pending_stories, {})
            api.assert_not_called()

    async def test_capability_questions_and_greetings_do_not_create_stories(self):
        for language, examples, marker, invitations in (
            ("en", ("Tell me what you were created to do", "HI!!", "Hello, who are you?", "Help?"),
             "3-scene Christmas story", ("bear", "neighbors", "Send me your idea")),
            ("es", ("¿qué podés hacer?", "hola", "¿Para qué sirves?", "¿Cómo—funciona?", "ayuda"),
             "cuento navideño de 3 escenas", ("oso", "vecinos", "escribime tu idea")),
        ):
            with patch.object(agent, "post_to_api") as api, patch.object(agent, "write_chat_story") as generate:
                for example in examples:
                    with self.subTest(language=language, example=example):
                        reply = await self.turn("@luxpine-agent " + example)
                        self.assertIn(marker, reply.text())
                        self.assertIn("https://luxpine.vercel.app", reply.text())
                        for invitation in invitations:
                            self.assertIn(invitation, reply.text())
                api.assert_not_called()
                generate.assert_not_called()
        self.assertFalse(agent.pending_stories)

    async def test_help_variations_do_not_open_the_audience_picker(self):
        cases = {
            "@luxpine-agent que puedes hacer tu?": "Soy LuxPine",
            "@luxpine-agent what can you do?": "I'm LuxPine",
            "@luxpine-agent:  ¡Qué podés hacer, vos?!": "Soy LuxPine",
            "@otro.bot, @luxpine-agent: tú qué puedes hacer": "Soy LuxPine",
            "para qué sirves tú": "Soy LuxPine",
            "qué hace LuxPine": "Soy LuxPine",
            "what can you actually do": "I'm LuxPine",
            "tell me what you were created to do": "I'm LuxPine",
            "@luxpine-agent: who are you?": "I'm LuxPine",
            "cómo te uso": "Con escribir la idea alcanza",
            "como solo escribo la idea y ya": "Con escribir la idea alcanza",
            "y ahora qué escribo": "Con escribir la idea alcanza",
            "how do i use you": "Just sharing your idea is enough",
        }
        with patch.object(agent, "post_to_api") as api, patch.object(agent, "write_chat_story") as generate:
            for idea, marker in cases.items():
                with self.subTest(idea=idea):
                    reply = await self.turn(idea)
                    self.assertIn(marker, reply.text())
                    self.assertEqual(len(reply.content), 1)
                    self.assertNotIn("1)", reply.text())
                    self.assertFalse(agent.pending_stories)
            api.assert_not_called()
            generate.assert_not_called()

    async def test_repeated_help_without_a_story_has_no_reminder(self):
        with patch.object(agent, "post_to_api") as api:
            for question in ("qué puedes hacer", "qué puedes hacer"):
                reply = await self.turn(question)
                self.assertIn("Soy LuxPine", reply.text())
                self.assertNotIn("pendiente", reply.text())
                self.assertNotIn("Elegí 1, 2 o 3", reply.text())
                self.assertFalse(agent.pending_stories)
            api.assert_not_called()

    async def test_prompt_guidance_matches_current_optional_audience_flow(self):
        for example, expected in (
            ("como solo escribo la idea y ya?", (
                "¡Sí, exacto! Con escribir la idea alcanza.", "**Título.**", "**Público.**",
                "1 (Infantil), 2 (Para grandes) o 3 (Omitir)", "**Temática.**", "1 a 3 palabras",
            )),
            ("do i need a title or audience?", (
                "Yes, exactly! Just sharing your idea is enough.", "**Title.**", "**Audience.**",
                "1 (Kids), 2 (Adults), or 3 (Skip)", "**Theme.**", "1 to 3 words",
            )),
        ):
            with self.subTest(example=example), patch.object(agent, "post_to_api") as api:
                reply = await self.turn(example)
                for fragment in expected:
                    self.assertIn(fragment, reply.text())
                api.assert_not_called()
        self.assertFalse(agent.pending_stories)

    async def test_story_requests_with_help_phrases_stay_in_generation_flow(self):
        idea = "Create a story about a robot wondering what it was created to do"
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            reply = await self.turn(idea)
            self.assertIn("Who is the story for?", reply.text())
            self.assertEqual(agent.pending_stories["test-sender"].idea, idea)
            generate.assert_not_called()
            await self.turn("1")
            spanish = "Creá un cuento para grandes sobre alguien que pregunta «¿qué podés hacer?»."
            await self.turn(spanish)
            self.assertEqual([call.args for call in generate.call_args_list], [(idea, "kids"), (spanish, "adults")])

    async def test_guidance_keeps_the_pending_idea_and_its_card_available(self):
        idea = "Escribí un cuento sobre un oso en la plaza."
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            await self.turn(idea)
            pending = agent.pending_stories["test-sender"]
            self.assertTrue(pending.prompt_sent)
            for question, reminder in (
                ("¿Qué podés hacer?", f"Tu idea «{idea}» sigue pendiente. Elegí 1, 2 o 3"),
                ("Do I need a theme?", f"Your idea “{idea}” is still waiting. Choose 1, 2 or 3"),
            ):
                reply = await self.turn(question)
                self.assertIn(reminder, reply.text())
                self.assertEqual(len(reply.content), 1)
                self.assertIs(agent.pending_stories["test-sender"], pending)
                repeated = await self.turn(question)
                self.assertNotIn(idea, repeated.text())
                self.assertIs(agent.pending_stories["test-sender"], pending)
            generate.assert_not_called()
            await self.turn(content=[create_card_response_content(
                card_id=pending.card_id, selection={"audience_choice": "2"},
            )])
            generate.assert_called_once_with(idea, "adults")
            self.assertFalse(agent.pending_stories)

    async def test_failed_delivery_does_not_register_a_pending_story(self):
        idea = "Creá un cuento sobre un farol."
        with patch.object(agent, "post_to_api") as api:
            reply = await self.turn(idea, delivery=DeliveryStatus.FAILED)
            self.assertIsNotNone(extract_card(reply.content[-1]))
            self.assertFalse(agent.pending_stories)
            self.assertNotIn("sigue pendiente", (await self.turn("qué puedes hacer")).text())
            self.assertIn("Mandame una idea", (await self.turn("@luxpine-agent: (2)!")).text())
            api.assert_not_called()

    async def test_invalid_or_expired_pending_entries_are_discarded(self):
        with patch.object(agent, "monotonic", return_value=100), patch.object(agent, "post_to_api") as api:
            for idea, sent, expires_at in (
                ("@luxpine-agent: qué puedes hacer tú?", True, 160),
                ("@luxpine-agent: ?!", True, 160),
                ("Write a story about a bear.", False, 160),
                ("Write a story about a bear.", True, 100),
            ):
                with self.subTest(idea=idea, sent=sent, expires_at=expires_at):
                    pending = agent.PendingStory(idea, "en", STORY_ID, expires_at, prompt_sent=sent)
                    agent.pending_stories["test-sender"] = pending
                    self.assertNotIn("waiting", (await self.turn("what can you do")).text().split("\n\n")[-1])
                    self.assertFalse(agent.pending_stories)
                    agent.pending_stories["test-sender"] = pending
                    self.assertIn("Send me a story idea", (await self.turn("3")).text())
                    self.assertFalse(agent.pending_stories)
            api.assert_not_called()

    async def test_public_menu_records_sent_status_and_normalizes_choices(self):
        idea = "Creá un cuento sobre un farol."
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            await self.turn(idea, delivery=DeliveryStatus.SENT)
            self.assertTrue(agent.pending_stories["test-sender"].prompt_sent)
            await self.turn("@luxpine-agent, (2)!")
            generate.assert_called_once_with(idea, "adults")
            self.assertFalse(agent.pending_stories)

    async def test_title_on_its_own_line_is_used_for_generation_and_save(self):
        idea = "Creá una historia para chicos sobre un coro.\nTítulo: El coro de la plaza"
        await self.check_chat(
            idea, idea, "es", "El coro de la plaza", "Escena",
            ["El coro llegó.", "El público aplaudió.", "Volvieron a cantar."],
            title_hint="El coro de la plaza",
        )

    async def test_unspecified_audience_has_localized_text_and_real_buttons(self):
        with patch.object(agent, "post_to_api") as api:
            for sender, idea, labels in (
                ("es", "Escribí una historia de un farol.", ("Infantil", "Para grandes", "Me da igual (omitir)")),
                ("en", "Write a story about a lantern.", ("Kids", "Adults", "Doesn't matter (skip)")),
            ):
                with self.subTest(sender=sender):
                    reply = await self.turn(idea, sender=sender)
                    for number, label in enumerate(labels, 1):
                        self.assertIn(f"{number}) {label}", reply.text())
                    card = extract_card(reply.content[-1])
                    self.assertEqual(card.card_id, agent.pending_stories[sender].card_id)
                    self.assertEqual(tuple(button.label for button in card.payload.root.children), labels)
                    self.assertNotIsInstance(reply.content[-1], agent.EndSessionContent)
            api.assert_not_called()

    async def test_numbered_choices_and_skip_reach_generation_and_save(self):
        idea = "Escribí una historia sobre un pueblo. Temática: aventura."
        for choice, audience, skip in (
            ("1", "kids", False), ("2", "adults", False), ("3", "kids", True), ("omitir", "kids", True),
        ):
            with self.subTest(choice=choice):
                await self.check_chat(
                    idea, idea, "es", "El farol", "Escena",
                    ["El farol se apagó.", "Llegó una vecina.", "Volvió la luz."],
                    audience=audience, tone="adventure", theme="Aventura", choice=choice, skip=skip,
                )

    async def test_text_aliases_keep_original_idea_and_clear_pending(self):
        idea = "Write a story about a fox."
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            for choice, audience in {
                "infantil": "kids", "chicos": "kids", "kids": "kids", "para grandes": "adults",
                "adultos": "adults", "adults": "adults", "me da igual": None, "cualquiera": None,
                "skip": None, "any": None,
            }.items():
                with self.subTest(choice=choice):
                    await self.turn(idea)
                    await self.turn(choice)
                    generate.assert_called_with(idea, audience)
                    self.assertFalse(agent.pending_stories)

    async def test_new_idea_replaces_pending_and_cancel_clears_it(self):
        original = "Inventá una historia sobre una linterna."
        replacement = "Write a story about a fox."
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            await self.turn(original)
            await self.turn(replacement)
            await self.turn("2")
            generate.assert_called_once_with(replacement, "adults")
            await self.turn(original)
            reply = await self.turn("cancelar")
            self.assertIn("Cancelé", reply.text())
            await self.turn("1")
            generate.assert_called_once()
            self.assertFalse(agent.pending_stories)

    async def test_explicit_new_request_bypasses_and_clears_pending(self):
        idea = "Write a story for adults about a lantern."
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            await self.turn("Inventá una historia sobre un zorro.")
            await self.turn(idea)
            generate.assert_called_once_with(idea, "adults")
            self.assertFalse(agent.pending_stories)

    async def test_empty_invalid_and_expired_choices(self):
        with patch.object(agent, "post_to_api") as api, patch.object(agent, "monotonic", return_value=100) as clock:
            await self.turn("Write a story about a fox.")
            state = agent.pending_stories["test-sender"]
            for text in ("", "…", "4", "option 4", "maybe"):
                with self.subTest(text=text):
                    self.assertIn("Choose 1, 2 or 3", (await self.turn(text)).text())
                    self.assertIs(agent.pending_stories["test-sender"], state)
            clock.return_value += agent.PENDING_SECONDS
            self.assertIn("Send me a story idea", (await self.turn("1")).text())
            self.assertFalse(agent.pending_stories)
            api.assert_not_called()

    async def test_sdk_card_and_legacy_json_are_correlated_to_pending_sender_and_idea(self):
        original = "Write a story about a fox."
        replacement = "Inventá una historia sobre una linterna."
        with patch.object(agent, "write_chat_story", return_value="story") as generate:
            first = extract_card((await self.turn(original)).content[-1])
            values = first.payload.root.children[0].action.selection
            incoming = [create_card_response_content(card_id=first.card_id, selection=values)]
            self.assertIn("no longer available", (await self.turn(sender="someone-else", content=incoming)).text())
            updated = extract_card((await self.turn(replacement)).content[-1])
            self.assertIn("ya no está disponible", (await self.turn(content=incoming)).text())
            generate.assert_not_called()
            self.assertIn("Elegí 1, 2 o 3", (await self.turn(content=[
                create_card_response_content(card_id=updated.card_id, selection={"audience_choice": "4"}),
            ])).text())
            await self.turn(json.dumps(updated.payload.root.children[1].action.selection))
            generate.assert_called_once_with(replacement, "adults")

            current = extract_card((await self.turn(original)).content[-1])
            await self.turn(content=[create_card_response_content(
                card_id=current.card_id, selection=current.payload.root.children[0].action.selection,
            )])
            self.assertEqual(generate.call_count, 2)
            generate.assert_called_with(original, "kids")
            self.assertFalse(agent.pending_stories)

    async def test_sdk_card_can_be_cancelled(self):
        with patch.object(agent, "post_to_api") as api:
            card = extract_card((await self.turn("Write a story about a fox.")).content[-1])
            reply = await self.turn(content=[create_card_response_content(card_id=card.card_id, cancelled=True)])
            self.assertIn("I cancelled", reply.text())
            self.assertFalse(agent.pending_stories)
            api.assert_not_called()
