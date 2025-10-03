from unittest.mock import AsyncMock

import pytest


@pytest.mark.asyncio
async def test_create_chat_and_send_message(client, monkeypatch):
    publish_mock = AsyncMock()
    monkeypatch.setattr("app.schema.redis_pubsub.publish", publish_mock)

    create_chat_mutation = """
    mutation CreateChat($name: String!) {
      createChat(name: $name) {
        id
        name
      }
    }
    """

    create_response = await client.post(
        "/graphql",
        json={"query": create_chat_mutation, "variables": {"name": "General"}},
    )
    create_payload = create_response.json()
    assert "errors" not in create_payload
    chat = create_payload["data"]["createChat"]

    send_message_mutation = """
    mutation SendMessage($chatId: ID!, $sender: String!, $text: String!) {
      sendMessage(chatId: $chatId, sender: $sender, text: $text) {
        id
        chatId
        sender
        text
      }
    }
    """

    send_response = await client.post(
        "/graphql",
        json={
            "query": send_message_mutation,
            "variables": {
                "chatId": chat["id"],
                "sender": "alice",
                "text": "Hello world",
            },
        },
    )
    send_payload = send_response.json()
    assert "errors" not in send_payload
    message = send_payload["data"]["sendMessage"]
    assert message["text"] == "Hello world"

    publish_mock.assert_awaited_once()
    channel_arg, payload_arg = publish_mock.call_args.args
    assert channel_arg == f"chat:{chat['id']}"
    assert payload_arg["sender"] == "alice"

    messages_query = """
    query Messages($chatId: ID!) {
      messages(chatId: $chatId) {
        id
        text
        sender
      }
    }
    """

    messages_response = await client.post(
        "/graphql",
        json={"query": messages_query, "variables": {"chatId": chat["id"]}},
    )
    messages_payload = messages_response.json()
    assert "errors" not in messages_payload
    items = messages_payload["data"]["messages"]
    assert len(items) == 1
    assert items[0]["text"] == "Hello world"
