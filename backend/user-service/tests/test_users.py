import pytest


@pytest.mark.asyncio
async def test_create_and_fetch_user(client):
    create_mutation = """
    mutation CreateUser($username: String!) {
      createUser(username: $username) {
        id
        username
      }
    }
    """

    response = await client.post(
        "/graphql",
        json={"query": create_mutation, "variables": {"username": "alice"}},
    )
    payload = response.json()
    assert "errors" not in payload
    created = payload["data"]["createUser"]
    assert created["username"] == "alice"

    list_query = """
    query Users {
      users {
        id
        username
      }
    }
    """

    list_response = await client.post("/graphql", json={"query": list_query})
    list_payload = list_response.json()
    assert "errors" not in list_payload
    users = list_payload["data"]["users"]
    assert len(users) == 1
    assert users[0]["username"] == "alice"


@pytest.mark.asyncio
async def test_duplicate_username_rejected(client):
    mutation = """
    mutation CreateUser($username: String!) {
      createUser(username: $username) {
        id
      }
    }
    """

    await client.post(
        "/graphql",
        json={"query": mutation, "variables": {"username": "bob"}},
    )

    duplicate_response = await client.post(
        "/graphql",
        json={"query": mutation, "variables": {"username": "bob"}},
    )
    payload = duplicate_response.json()
    assert "errors" in payload
    assert "already exists" in payload["errors"][0]["message"]
