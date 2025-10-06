# Converge Chat Challenge

A scalable real-time chat system implemented with Python microservices (FastAPI + Strawberry GraphQL) and a React + Apollo Client frontend. Real-time message delivery is handled with GraphQL subscriptions and Redis Pub/Sub to support multiple chat-service replicas.

## Live Demo


https://github.com/user-attachments/assets/8e112929-0705-4d70-a8a1-38f3d78b69e7



## Architecture Overview

- **User Service** (`backend/user-service`)
  - FastAPI + Strawberry GraphQL API
  - PostgreSQL persistence via async SQLAlchemy
  - Responsible for creating and listing users
- **Chat Service** (`backend/chat-service`)
  - FastAPI + Strawberry GraphQL API with subscriptions
  - Stores chats and messages in PostgreSQL
  - Publishes new messages to Redis so every replica can fan out updates
- **Frontend** (`frontend`)
  - Vite + React + Apollo Client
  - Manages user selection, chat room management, message history, and live updates via `messageAdded` subscription
- **Infrastructure**
  - Docker Compose orchestration for both services, Redis, Postgres databases, and the React dev server
  - Redis Pub/Sub ensures subscription scale-out across chat-service instances

## Getting Started with Docker Compose

1. Copy the environment template and adjust if needed:
   ```bash
   cp .env.example .env
   ```
2. Build and start all services:
   ```bash
   docker compose up --build
   ```
3. Access the apps:
   - Frontend (Vite dev server): http://localhost:5173
   - User GraphQL API: http://localhost:8001/graphql
   - Chat GraphQL API (queries/mutations): http://localhost:8002/graphql
   - Chat GraphQL Subscriptions (WebSocket): ws://localhost:8002/graphql

### Scaling the Chat Service

Redis keeps subscriptions in sync across replicas. To see this in action:
```bash
# Start an additional chat-service replica
docker compose up --scale chat-service=2 -d
```
Every replica will publish/receive messages through Redis, so connected clients stay synchronized.

## Local Development Without Docker

Each service can run locally with Python 3.11 and Node.js 18.

### User Service
```bash
cd backend/user-service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export USER_SERVICE_DATABASE_URL="postgresql+asyncpg://user_service:user_service@localhost:5433/user_service"
uvicorn app.main:app --reload --port 8001
```

### Chat Service
```bash
cd backend/chat-service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export CHAT_SERVICE_DATABASE_URL="postgresql+asyncpg://chat_service:chat_service@localhost:5434/chat_service"
export CHAT_SERVICE_REDIS_URL="redis://localhost:6379/0"
uvicorn app.main:app --reload --port 8002
```

Ensure Postgres and Redis are running locally (Docker Compose spin-up or manual containers) before launching.

### Frontend
```bash
cd frontend
npm install
npm run dev
```
The Vite dev server respects `VITE_*` variables defined in `.env` or your shell.

## Testing

Both Python services include pytest suites. Activate the virtualenv for each service and run:
```bash
pytest
```
The tests run against an ephemeral SQLite database and mock Redis interactions for the chat service.

## GraphQL Examples

### Create a User (User Service)
```graphql
mutation {
  createUser(username: "alice") {
    id
    username
    createdAt
  }
}
```

### Create a Chat & Send a Message (Chat Service)
```graphql
mutation {
  createChat(name: "General") {
    id
    name
  }
}

mutation {
  sendMessage(chatId: "<chat-id>", sender: "alice", text: "Hello") {
    id
    sender
    text
    createdAt
  }
}
```

### Subscribe to New Messages
```graphql
subscription {
  messageAdded(chatId: "<chat-id>") {
    id
    sender
    text
    createdAt
  }
}
```

## Trade-offs & Future Work

- **Authentication**: Not implemented by design; services assume a trusted client.
- **Migrations**: SQLAlchemy `create_all` is used on startup. Production systems should adopt Alembic migrations.
- **Message Ordering**: Ordering relies on database `created_at` timestamps. For higher throughput, consider server-generated sequence numbers.
- **Transport Security**: TLS termination and WSS endpoints would be handled by upstream infrastructure (e.g., reverse proxy or ingress controller).

## Repository Structure

```
backend/
  chat-service/
    app/
    tests/
    Dockerfile
  user-service/
    app/
    tests/
    Dockerfile
frontend/
  src/
  Dockerfile
```




