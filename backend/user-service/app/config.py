from functools import lru_cache
from pydantic import BaseSettings


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    database_url: str = (
        "postgresql+asyncpg://user_service:user_service@user-db:5432/user_service"
    )

    class Config:
        env_prefix = "USER_SERVICE_"
        env_file = ".env"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
