import { ApolloClient, ApolloProvider, HttpLink, InMemoryCache, split } from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { getMainDefinition } from "@apollo/client/utilities";
import { createClient } from "graphql-ws";
import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import "./styles.css";

const chatHttpUrl = import.meta.env.VITE_CHAT_HTTP_URL ?? "http://localhost:8002/graphql";
const chatWsUrl = import.meta.env.VITE_CHAT_WS_URL ?? "ws://localhost:8002/graphql";
const userHttpUrl = import.meta.env.VITE_USER_HTTP_URL ?? "http://localhost:8001/graphql";

const httpLink = new HttpLink({ uri: chatHttpUrl });

const wsLink = new GraphQLWsLink(
  createClient({
    url: chatWsUrl,
    connectionParams: {},
  })
);

const splitLink = split(
  ({ query }) => {
    const definition = getMainDefinition(query);
    return (
      definition.kind === "OperationDefinition" && definition.operation === "subscription"
    );
  },
  wsLink,
  httpLink
);

const chatClient = new ApolloClient({
  link: splitLink,
  cache: new InMemoryCache(),
});

const userClient = new ApolloClient({
  link: new HttpLink({ uri: userHttpUrl }),
  cache: new InMemoryCache(),
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ApolloProvider client={chatClient}>
      <App userClient={userClient} />
    </ApolloProvider>
  </React.StrictMode>
);
