# Genie streaming protocol

The Genie backend is independent of the future Next.js frontend. Chat requests use
`POST /api/genie/chat` and require an `Authorization: Bearer <Twiggy JWT>` header.

Request body:

```json
{
  "messages": [
    { "role": "user", "content": "Find vegetarian restaurants in Jaipur" }
  ]
}
```

The response is `text/event-stream`. Each event has an `event` name and a JSON
`data` object:

```text
event: genie.message
data: {"type":"status","status":"ready"}

event: genie.message
data: {"type":"text","text":"..."}

event: genie.done
data: {"type":"done"}
```

Later events may include:

```text
event: genie.message
data: {"type":"tool-status","status":"started","toolName":"search_restaurants"}

event: genie.message
data: {"type":"tool-result","toolName":"search_restaurants","output":{"data":[]}}

event: genie.message
data: {"type":"error","code":"GEMINI_RATE_LIMITED","message":"Gemini is busy. Please try again shortly."}
```

The response keeps this event protocol stable. A future Next.js client can
consume the stream with `fetch()` and a stream reader without depending on the
agent implementation.

The request may include `conversationId` to resolve a server-side conversation.
The `genie.done` event includes the conversation ID. Conversation state is
authenticated by the bearer token and expires according to
`GENIE_CONVERSATION_TTL_MS`.

Order placement is intentionally not part of the Gemini tool set. After a
successful `preview_order`, the application can call:

```http
POST /api/genie/orders/confirm
Authorization: Bearer <Twiggy JWT>
Content-Type: application/json

{
  "conversationId": "<conversation-id>",
  "confirmed": true,
  "additionalHighValueConfirmation": false
}
```

The confirmation endpoint never accepts a confirmation ID from the caller. It
uses the genuine preview ID stored in authenticated server-side conversation
state and invokes MCP `place_order` through a trusted server path.

The bearer token is never included in the stream or logged. The MCP integration
will forward the exact authorization header to the existing MCP server, which
will authenticate it through the Commerce API.
