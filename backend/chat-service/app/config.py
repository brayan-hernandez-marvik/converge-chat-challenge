from functools import lru_cache

from pydantic import BaseSettings


class Settings(BaseSettings):
    database_url: str = (
        "postgresql+asyncpg://chat_service:chat_service@chat-db:5432/chat_service"
    )
    redis_url: str = "redis://redis:6379/0"

    class Config:
        env_prefix = "CHAT_SERVICE_"
        env_file = ".env"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
