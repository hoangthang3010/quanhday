import secrets
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Quanh Đây API"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+asyncpg://localhub:localhub@localhost:5432/localhub"
    cors_origins: list[str] = ["http://localhost:3000"]
    debug: bool = False
    jwt_secret_key: str = secrets.token_urlsafe(48)
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    nominatim_user_agent: str = "QuanhDay/0.1 (configure contact information before deployment)"
    media_storage_path: Path = Path("/tmp/quanhday-media")

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()
