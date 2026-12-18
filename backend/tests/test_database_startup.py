from unittest import TestCase
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from psycopg.errors import UndefinedColumn
from sqlalchemy.exc import ProgrammingError

from backend.app import config
from backend.app.database import DatabaseNotConfigured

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
