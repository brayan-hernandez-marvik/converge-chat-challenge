import {
  ApolloClient,
  NormalizedCacheObject,
  gql,
  useMutation,
  useQuery,
  useSubscription,
} from "@apollo/client";
import { useCallback, useEffect, useMemo, useState } from "react";

import "./App.css";

const GET_USERS = gql`
  query Users {
    users {
      id
      username
      createdAt
    }
  }
`;

const CREATE_USER = gql`
  mutation CreateUser($username: String!) {
    createUser(username: $username) {
      id
      username
      createdAt
    }
  }
`;

const GET_CHATS = gql`
  query Chats {
    chats {
      id
      name
      createdAt
    }
  }
`;

const CREATE_CHAT = gql`
  mutation CreateChat($name: String!) {
    createChat(name: $name) {
      id
      name
      createdAt
    }
  }
`;

const GET_MESSAGES = gql`
  query Messages($chatId: ID!, $limit: Int) {
    messages(chatId: $chatId, limit: $limit) {
      id
      chatId
      sender
      text
      createdAt
    }
  }
`;

const SEND_MESSAGE = gql`
  mutation SendMessage($chatId: ID!, $sender: String!, $text: String!) {
    sendMessage(chatId: $chatId, sender: $sender, text: $text) {
      id
      chatId
      sender
      text
      createdAt
    }
  }
`;

const MESSAGE_ADDED = gql`
  subscription MessageAdded($chatId: ID!) {
    messageAdded(chatId: $chatId) {
      id
      chatId
      sender
      text
      createdAt
    }
  }
`;

type User = {
  id: string;
  username: string;
  createdAt: string;
};

type Chat = {
  id: string;
  name: string;
  createdAt: string;
};

type Message = {
  id: string;
  chatId: string;
  sender: string;
  text: string;
  createdAt: string;
};

type AppProps = {
  userClient: ApolloClient<NormalizedCacheObject>;
};

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function App({ userClient }: AppProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedChatId, setSelectedChatId] = useState<string>("");
  const [newUsername, setNewUsername] = useState<string>("");
  const [newChatName, setNewChatName] = useState<string>("");
  const [messageText, setMessageText] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [userError, setUserError] = useState<string>("");
  const [chatError, setChatError] = useState<string>("");
  const [messageError, setMessageError] = useState<string>("");

  const fetchUsers = useCallback(async () => {
    try {
      const { data } = await userClient.query<{ users: User[] }>({
        query: GET_USERS,
        fetchPolicy: "network-only",
      });
      setUsers(data.users);
    } catch (error) {
      console.error("Unable to load users", error);
      setUserError("Failed to load users");
    }
  }, [userClient]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId]
  );

  const {
    data: chatsData,
    loading: chatsLoading,
    error: chatsError,
    refetch: refetchChats,
  } = useQuery<{ chats: Chat[] }>(GET_CHATS);

  const chats = chatsData?.chats ?? [];

  const { data: messagesData } = useQuery<{ messages: Message[] }>(GET_MESSAGES, {
    variables: { chatId: selectedChatId, limit: 200 },
    skip: !selectedChatId,
    fetchPolicy: "network-only",
  });

  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }
    if (messagesData?.messages) {
      setMessages(messagesData.messages);
    }
  }, [messagesData, selectedChatId]);

  useSubscription(MESSAGE_ADDED, {
    variables: { chatId: selectedChatId },
    skip: !selectedChatId,
    onData: ({ data }) => {
      const payload = data?.data?.messageAdded as Message | undefined;
      if (!payload) {
        return;
      }
      setMessages((prev) => {
        if (prev.some((message) => message.id === payload.id)) {
          return prev;
        }
        return [...prev, payload];
      });
    },
  });

  const [createChatMutation, { loading: creatingChat }] = useMutation(CREATE_CHAT);
  const [sendMessageMutation, { loading: sendingMessage }] = useMutation(SEND_MESSAGE);

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newUsername.trim()) {
      setUserError("Username is required");
      return;
    }
    try {
      setUserError("");
      const { data } = await userClient.mutate<{ createUser: User }>({
        mutation: CREATE_USER,
        variables: { username: newUsername },
      });
      if (data?.createUser) {
        await fetchUsers();
        setSelectedUserId(data.createUser.id);
        setNewUsername("");
      }
    } catch (error: unknown) {
      console.error("Unable to create user", error);
      setUserError(
        error instanceof Error ? error.message : "Failed to create user"
      );
    }
  };

  const handleCreateChat = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newChatName.trim()) {
      setChatError("Chat name is required");
      return;
    }
    try {
      setChatError("");
      const { data } = await createChatMutation({
        variables: { name: newChatName },
      });
      if (data?.createChat) {
        await refetchChats();
        setSelectedChatId(data.createChat.id);
        setNewChatName("");
      }
    } catch (error: unknown) {
      console.error("Unable to create chat", error);
      setChatError(error instanceof Error ? error.message : "Failed to create chat");
    }
  };

  const handleSelectChat = (chatId: string) => {
    setSelectedChatId(chatId);
  };

  const handleSendMessage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedChatId) {
      setMessageError("Select a chat before sending messages");
      return;
    }
    if (!selectedUser) {
      setMessageError("Select a user before sending messages");
      return;
    }
    if (!messageText.trim()) {
      setMessageError("Message text is required");
      return;
    }
    try {
      setMessageError("");
      await sendMessageMutation({
        variables: {
          chatId: selectedChatId,
          sender: selectedUser.username,
          text: messageText,
        },
      });
      setMessageText("");
    } catch (error: unknown) {
      console.error("Unable to send message", error);
      setMessageError(
        error instanceof Error ? error.message : "Failed to send message"
      );
    }
  };

  return (
    <div className="app">
      <header className="app__header">
        <h1>Converge Chat</h1>
        <p>FastAPI + Strawberry + Apollo Client real-time demo</p>
      </header>
      <main className="app__grid">
        <section className="panel">
          <h2>Users</h2>
          <form className="form" onSubmit={handleCreateUser}>
            <label className="form__label" htmlFor="new-user">
              Create user
            </label>
            <div className="form__row">
              <input
                id="new-user"
                type="text"
                placeholder="e.g. alice"
                value={newUsername}
                onChange={(event) => setNewUsername(event.target.value)}
              />
              <button type="submit">Add</button>
            </div>
            {userError && <p className="error">{userError}</p>}
          </form>

          <label className="form__label" htmlFor="user-select">
            Select active user
          </label>
          <select
            id="user-select"
            value={selectedUserId}
            onChange={(event) => setSelectedUserId(event.target.value)}
          >
            <option value="">Choose…</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.username}
              </option>
            ))}
          </select>
        </section>

        <section className="panel">
          <h2>Chats</h2>
          <form className="form" onSubmit={handleCreateChat}>
            <label className="form__label" htmlFor="new-chat">
              Create chat room
            </label>
            <div className="form__row">
              <input
                id="new-chat"
                type="text"
                placeholder="e.g. General"
                value={newChatName}
                onChange={(event) => setNewChatName(event.target.value)}
              />
              <button type="submit" disabled={creatingChat}>
                {creatingChat ? "Creating…" : "Create"}
              </button>
            </div>
            {(chatError || chatsError) && (
              <p className="error">{chatError || chatsError?.message}</p>
            )}
          </form>

          <div className="list">
            {chatsLoading && <p>Loading chats…</p>}
            {!chatsLoading && chats.length === 0 && (
              <p className="empty">No chats yet. Create one above.</p>
            )}
            {chats.map((chat) => (
              <button
                key={chat.id}
                className={`list__item ${
                  chat.id === selectedChatId ? "list__item--active" : ""
                }`}
                type="button"
                onClick={() => handleSelectChat(chat.id)}
              >
                <span className="list__title">{chat.name}</span>
                <span className="list__meta">{formatTimestamp(chat.createdAt)}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel panel--wide">
          <h2>Messages</h2>
          {selectedChatId ? (
            <>
              <div className="messages">
                {messages.length === 0 ? (
                  <p className="empty">No messages yet. Be the first to say hi!</p>
                ) : (
                  messages.map((message) => (
                    <div key={message.id} className="messages__item">
                      <div className="messages__meta">
                        <span className="messages__sender">{message.sender}</span>
                        <span className="messages__timestamp">
                          {formatTimestamp(message.createdAt)}
                        </span>
                      </div>
                      <p className="messages__text">{message.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form className="form form--horizontal" onSubmit={handleSendMessage}>
                <input
                  type="text"
                  placeholder={selectedUser ? `Message as ${selectedUser.username}` : "Select a user first"}
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  disabled={sendingMessage}
                />
                <button type="submit" disabled={sendingMessage}>
                  {sendingMessage ? "Sending…" : "Send"}
                </button>
              </form>
              {messageError && <p className="error">{messageError}</p>}
            </>
          ) : (
            <p className="empty">Pick a chat to view history and send messages.</p>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
