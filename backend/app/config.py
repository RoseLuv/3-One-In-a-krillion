from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://events:events@localhost:5432/events"

    # No default on purpose: the app must not start with a guessable signing key.
    jwt_secret: str = Field(min_length=32)
    access_token_minutes: int = 15
    refresh_token_days: int = 14
    cookie_secure: bool = True

    public_base_url: str = "http://localhost:5173"
    ics_domain: str = "event-app.local"

    storage_backend: str = "local"
    storage_dir: str = "./data/files"
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    s3_region: str = ""
    max_upload_mb: int = 25

    ai_provider: str = ""
    ai_timeout_seconds: float = 180.0

    # Perun (hackathon gateway, OpenAI-compatible). The key belongs in backend/.env only.
    perun_base_url: str = "https://api.telit-hackathon2026.com/v1"
    perun_api_key: str = ""
    perun_text_model: str = "deepseek-v4.1-flash"
    perun_vision_model: str = "glm-5.3-flash"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
