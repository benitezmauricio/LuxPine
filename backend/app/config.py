import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
LOCAL_FRONTEND = "http://localhost:5173"
DEFAULT_NEBIUS_MODEL = "meta-llama/Meta-Llama-3.1-8B-Instruct"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    database_url: SecretStr | None = None
    llm_api_key: SecretStr | None = None
    llm_base_url: str = ""
    llm_model: str = ""
    image_provider: str = ""
    image_api_key: SecretStr | None = None
    image_base_url: str = ""
    image_model: str = ""
    nebius_api_key: SecretStr | None = None
    nebius_model: str = DEFAULT_NEBIUS_MODEL
    allowed_origins: Annotated[list[str], NoDecode] = [LOCAL_FRONTEND]

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            value = json.loads(value) if value.lstrip().startswith("[") else value.split(",")
        origins = [origin.strip().rstrip("/") for origin in value if origin.strip()]
        return list(dict.fromkeys([LOCAL_FRONTEND, *origins]))


@lru_cache
def get_settings() -> Settings:
    return Settings()
