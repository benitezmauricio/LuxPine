from copy import deepcopy
from datetime import datetime, timezone
from unittest import TestCase
from unittest.mock import MagicMock, patch
from uuid import UUID

from fastapi.testclient import TestClient
from psycopg.errors import UndefinedColumn
from sqlalchemy.exc import ProgrammingError

from backend.app import config, migrate
from backend.app.database import DatabaseNotConfigured
from backend.app.models import Story, StoryScene
from backend.app.schemas import StoryCreate
from backend.app.seed import DEMO_STORIES

with patch.object(config, "get_settings", return_value=MagicMock(allowed_origins=[])):
    from backend.app import main


def missing_audience():
    return ProgrammingError("SELECT stories.audience", None, UndefinedColumn("internal test payload"))


class DatabaseStartupTests(TestCase):
    def tearDown(self):
        main.app.dependency_overrides.clear()

    def test_stories_reports_schema_failure_without_logging_raw_error(self):
        session = MagicMock()
        session.execute.side_effect = missing_audience()
        main.app.dependency_overrides[main.get_session] = lambda: session

        with self.assertLogs(main.logger, level="ERROR") as logs:
            response = TestClient(main.app).get("/api/v1/stories")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"detail": "PostgreSQL no disponible."})
        self.assertIn("GET /api/v1/stories", logs.output[0])
        self.assertIn("driver_exception=UndefinedColumn sqlstate=42703 reason=undefined_column", logs.output[0])
        self.assertNotIn("internal test payload", logs.output[0])
        self.assertNotIn("SELECT stories.audience", logs.output[0])

    def test_health_probes_the_story_schema(self):
        engine = MagicMock()
        execute = engine.connect.return_value.__enter__.return_value.execute
        execute.side_effect = missing_audience()
        with patch.object(main, "get_engine", return_value=engine), self.assertLogs(main.logger, level="ERROR"):
            response = TestClient(main.app).get("/api/v1/health")

        self.assertEqual(response.status_code, 503)
        statement = str(execute.call_args.args[0])
        self.assertIn("stories.audience", statement)
        self.assertIn("story_scenes.image_url", statement)
        self.assertNotIn("SELECT 1", statement)

    def test_lifespan_initializes_before_serving_requests(self):
        session = MagicMock()
        session.execute.return_value.mappings.return_value = []
        main.app.dependency_overrides[main.get_session] = lambda: session
        with patch.object(main, "initialize_database_schema") as initialize, TestClient(main.app) as client:
            initialize.assert_called_once_with()
            self.assertEqual(client.get("/api/v1/stories").json(), [])

    def test_missing_database_config_keeps_service_available(self):
        def no_database():
            raise DatabaseNotConfigured("internal test configuration")

        main.app.dependency_overrides[main.get_session] = no_database
        with (
            patch.object(main, "initialize_database_schema", side_effect=DatabaseNotConfigured()),
            self.assertLogs(main.logger, level="ERROR") as logs,
            TestClient(main.app) as client,
        ):
            self.assertEqual(client.get("/openapi.json").status_code, 200)
            response = client.get("/api/v1/stories")
        self.assertEqual(response.status_code, 503)
        self.assertTrue(all("reason=configuration" in message for message in logs.output))
        self.assertTrue(all("internal test configuration" not in message for message in logs.output))

    def test_column_cleanup_and_backfill_are_idempotent(self):
        columns = {
            "stories": {"language", "audience", "translations", "weather"},
            "story_scenes": {"image_prompt", "image_url", "mood"},
        }
        audiences = [None, "adults", "kids"]
        updates = []
        inspector = MagicMock()
        inspector.get_columns.side_effect = lambda table: [{"name": name} for name in columns[table]]
        connection = MagicMock()

        def execute(sql):
            statement = str(sql)
            if statement == "UPDATE stories SET audience = 'kids' WHERE audience IS NULL":
                updates.append(audiences.count(None))
                audiences[:] = ["kids" if audience is None else audience for audience in audiences]
            else:
                _, _, table, _, _, _, _, column = statement.split()
                columns[table].remove(column)

        connection.execute.side_effect = execute
        with patch.object(migrate, "inspect", return_value=inspector):
            migrate.migrate_story_columns(connection)
            migrate.migrate_story_columns(connection)

        self.assertEqual(columns, {
            "stories": {"language", "audience", "translations"},
            "story_scenes": {"image_prompt", "image_url"},
        })
        self.assertEqual(audiences, ["kids", "adults", "kids"])
        self.assertEqual(updates, [1, 0])
        self.assertEqual(connection.execute.call_count, 4)

    def test_seed_payloads_store_audience_and_language(self):
        for _, story in DEMO_STORIES:
            self.assertEqual(story.audience, "kids")
            self.assertEqual(story.language, "es")
            self.assertEqual(len(story.scenes), 3)

    def test_theme_cleanup_preserves_words_and_uses_language_fallback(self):
        _, seed = DEMO_STORIES[0]
        for text, language, expected in (
            ("  Comedia    navideña satírica…  ", "es", "Comedia navideña satírica"),
            ("Funny adventurous snow-covered quest", "en", "Funny adventurous"),
            ("Extraordinarilylonginventedtheme shorter", "en", "Christmas"),
            (" …!!! ", "es", "Navidad"),
        ):
            with self.subTest(theme=text, language=language):
                story = StoryCreate.model_validate({**seed.model_dump(), "theme": text, "language": language})
                self.assertEqual(story.theme, expected)

    def test_create_defaults_audience_and_normalizes_theme_before_insert(self):
        raw_id, seed = DEMO_STORIES[0]
        session = MagicMock()
        main.app.dependency_overrides[main.get_session] = lambda: session

        def insert(_session, payload, *, image_urls):
            return Story(
                **payload.model_dump(exclude={"scenes"}),
                id=UUID(raw_id), tree_slot=1, created_at=datetime.now(timezone.utc),
                scenes=[StoryScene(**scene.model_dump(), scene_order=i, image_url=image_urls[i - 1])
                        for i, scene in enumerate(payload.scenes, 1)],
            )

        request = seed.model_dump(exclude={"audience", "language"})
        request["theme"] = "  Aventura   sentimental con matices de sátira…  "
        with (
            patch.object(main, "insert_story", side_effect=insert) as save,
            patch.object(main, "generate_scene_images", return_value=[None] * 3),
            patch.object(main, "lock_story_writes"),
        ):
            client = TestClient(main.app)
            for extra in ({}, {"audience": None}, {"audience": "adults", "language": "en"}):
                with self.subTest(extra=extra):
                    response = client.post("/api/v1/stories", json={**request, **extra})
                    self.assertEqual(response.status_code, 201, response.json())
                    saved = save.call_args.args[1]
                    self.assertEqual(saved.audience, extra.get("audience") or "kids")
                    self.assertEqual(saved.language, extra.get("language", "es"))
                    self.assertEqual(saved.theme, "Aventura sentimental con")
            self.assertEqual(client.post("/api/v1/stories", json={**request, "audience": "invalid"}).status_code, 422)
            self.assertEqual(save.call_count, 3)

    def test_legacy_translation_read_preserves_stored_json(self):
        raw_id, seed = DEMO_STORIES[0]
        legacy = {"en": {
            "title": "The Little Fox", "theme": "A long theme already stored in the translation cache",
            "weather": "A clear night",
            "scenes": [{"narrative_text": f"Scene {i}", "visual_cue": "A shining star", "mood": "wonder"}
                       for i in range(1, 4)],
        }}
        saved = deepcopy(legacy)
        story = Story(
            **seed.model_dump(exclude={"scenes", "language"}), id=UUID(raw_id), tree_slot=1,
            created_at=datetime.now(timezone.utc), translations=legacy,
            scenes=[StoryScene(**scene.model_dump(), scene_order=i) for i, scene in enumerate(seed.scenes, 1)],
        )
        session = MagicMock()
        session.get.return_value = story
        session.scalar.return_value = story
        main.app.dependency_overrides[main.get_session] = lambda: session

        with patch.object(main, "translate_story") as translate:
            client = TestClient(main.app)
            detail = client.get(f"/api/v1/stories/{raw_id}")
            cached = client.post(f"/api/v1/stories/{raw_id}/translations", json={"language": "en"})
            translate.assert_not_called()
        self.assertEqual(detail.status_code, 200, detail.json())
        self.assertEqual(cached.status_code, 200, cached.json())
        self.assertIsNone(story.language)
        self.assertEqual(detail.json()["language"], "es")
        self.assertEqual(detail.json()["translations"]["en"], cached.json())
        self.assertEqual(set(cached.json()), {"title", "theme", "scenes"})
        self.assertEqual(set(cached.json()["scenes"][0]), {"narrative_text", "visual_cue"})
        self.assertEqual(cached.json()["theme"], legacy["en"]["theme"])
        self.assertEqual(story.translations, saved)
