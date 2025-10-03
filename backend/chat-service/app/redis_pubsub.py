import json
from typing import AsyncGenerator, Optional

from redis.asyncio import Redis

from .config import get_settings


class RedisPubSub:
    """Utility wrapper for publishing and subscribing to Redis channels."""

    def __init__(self, url: str):
        self._url = url
        self._client: Optional[Redis] = None

    @property
    def client(self) -> Redis:
        if self._client is None:
            self._client = Redis.from_url(
                self._url,
                encoding="utf-8",
                decode_responses=True,
                health_check_interval=30,
            )
        return self._client

    async def publish(self, channel: str, payload: dict) -> None:
        await self.client.publish(channel, json.dumps(payload))

    async def subscribe(self, channel: str) -> AsyncGenerator[dict, None]:
        pubsub = self.client.pubsub()
        await pubsub.subscribe(channel)
        try:
            async for message in pubsub.listen():
                if message["type"] != "message":
                    continue
                data = message["data"]
                yield json.loads(data) if isinstance(data, str) else data
        finally:
            await pubsub.unsubscribe(channel)
            await pubsub.close()

    async def close(self) -> None:
        if self._client is not None:
            await self._client.close()
            self._client = None


settings = get_settings()
redis_pubsub = RedisPubSub(settings.redis_url)
