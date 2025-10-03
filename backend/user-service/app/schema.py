from typing import List, Optional

import strawberry
from graphql import GraphQLError
from sqlalchemy import select
from strawberry.types import Info

from .db import SessionFactory
from .models import User


@strawberry.type
class UserType:
    id: strawberry.ID
    username: str
    created_at: str = strawberry.field(name="createdAt")


def to_user_type(user: User) -> UserType:
    return UserType(
        id=strawberry.ID(user.id),
        username=user.username,
        created_at=user.created_at.isoformat(),
    )


@strawberry.type
class Query:
    @strawberry.field(description="Return a user by unique identifier")
    async def user(self, info: Info, id: strawberry.ID) -> Optional[UserType]:
        async with SessionFactory() as session:
            instance = await session.get(User, str(id))
            return to_user_type(instance) if instance else None

    @strawberry.field(description="List all users ordered by creation time")
    async def users(self, info: Info) -> List[UserType]:
        async with SessionFactory() as session:
            result = await session.execute(select(User).order_by(User.created_at.asc()))
            return [to_user_type(user) for user in result.scalars().all()]


@strawberry.type
class Mutation:
    @strawberry.mutation(description="Create a new user with a unique username")
    async def create_user(self, info: Info, username: str) -> UserType:
        username = username.strip()
        if not username:
            raise GraphQLError("Username must not be empty")

        async with SessionFactory() as session:
            exists = await session.execute(
                select(User).where(User.username == username)
            )
            if exists.scalar_one_or_none():
                raise GraphQLError("Username already exists")

            user = User(username=username)
            session.add(user)
            await session.commit()
            await session.refresh(user)
            return to_user_type(user)


schema = strawberry.Schema(query=Query, mutation=Mutation)
