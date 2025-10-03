from typing import AsyncGenerator, List, Optional

import strawberry
from graphql import GraphQLError
from sqlalchemy import select
from strawberry.types import Info

from .db import SessionFactory
from .models import Chat, Message
from .redis_pubsub import redis_pubsub


@strawberry.type
class ChatType:
    id: strawberry.ID
    name: str
    created_at: str = strawberry.field(name="createdAt")


@strawberry.type
class MessageType:
    id: strawberry.ID
    chat_id: strawberry.ID = strawberry.field(name="chatId")
    sender: str
    text: str
    created_at: str = strawberry.field(name="createdAt")


def to_chat_type(chat: Chat) -> ChatType:
    return ChatType(
        id=strawberry.ID(chat.id),
        name=chat.name,
        created_at=chat.created_at.isoformat(),
    )


def to_message_type(message: Message) -> MessageType:
    return MessageType(
        id=strawberry.ID(message.id),
        chat_id=strawberry.ID(message.chat_id),
        sender=message.sender,
        text=message.text,
        created_at=message.created_at.isoformat(),
    )


@strawberry.type
class Query:
    @strawberry.field(description="List chats ordered by creation time")
    async def chats(self, info: Info) -> List[ChatType]:
        async with SessionFactory() as session:
            result = await session.execute(select(Chat).order_by(Chat.created_at.asc()))
            return [to_chat_type(chat) for chat in result.scalars().all()]

    @strawberry.field(description="Retrieve a chat by identifier")
    async def chat(self, info: Info, id: strawberry.ID) -> Optional[ChatType]:
        async with SessionFactory() as session:
            instance = await session.get(Chat, str(id))
            return to_chat_type(instance) if instance else None

    @strawberry.field(description="Fetch messages for a chat in chronological order")
    async def messages(
        self,
        info: Info,
        chat_id: strawberry.ID,
        limit: int = 50,
    ) -> List[MessageType]:
        limit = max(1, min(limit, 200))
        async with SessionFactory() as session:
            result = await session.execute(
                select(Message)
                .where(Message.chat_id == str(chat_id))
                .order_by(Message.created_at.asc())
                .limit(limit)
            )
            return [to_message_type(message) for message in result.scalars().all()]


@strawberry.type
class Mutation:
    @strawberry.mutation(description="Create a chat room with a unique name")
    async def create_chat(self, info: Info, name: str) -> ChatType:
        name = name.strip()
        if not name:
            raise GraphQLError("Chat name must not be empty")

        async with SessionFactory() as session:
            existing = await session.execute(select(Chat).where(Chat.name == name))
            if existing.scalar_one_or_none():
                raise GraphQLError("Chat name already exists")

            chat = Chat(name=name)
            session.add(chat)
            await session.commit()
            await session.refresh(chat)
            return to_chat_type(chat)

    @strawberry.mutation(description="Persist a chat message and fan it out to subscribers")
    async def send_message(
        self,
        info: Info,
        chat_id: strawberry.ID,
        sender: str,
        text: str,
    ) -> MessageType:
        sender = sender.strip()
        text = text.strip()
        if not sender:
            raise GraphQLError("Sender must not be empty")
        if not text:
            raise GraphQLError("Message text must not be empty")

        async with SessionFactory() as session:
            chat = await session.get(Chat, str(chat_id))
            if chat is None:
                raise GraphQLError("Chat not found")

            message = Message(chat_id=chat.id, sender=sender, text=text)
            session.add(message)
            await session.commit()
            await session.refresh(message)

        payload = {
            "id": message.id,
            "chat_id": message.chat_id,
            "sender": message.sender,
            "text": message.text,
            "created_at": message.created_at.isoformat(),
        }
        await redis_pubsub.publish(channel=f"chat:{message.chat_id}", payload=payload)
        return MessageType(**payload)  # type: ignore[arg-type]


@strawberry.type
class Subscription:
    @strawberry.subscription(description="Listen for new messages appended to a chat")
    async def message_added(
        self, info: Info, chat_id: strawberry.ID
    ) -> AsyncGenerator[MessageType, None]:
        channel = f"chat:{chat_id}"
        async for payload in redis_pubsub.subscribe(channel=channel):
            yield MessageType(
                id=strawberry.ID(payload["id"]),
                chat_id=strawberry.ID(payload["chat_id"]),
                sender=payload["sender"],
                text=payload["text"],
                created_at=payload["created_at"],
            )


schema = strawberry.Schema(query=Query, mutation=Mutation, subscription=Subscription)
