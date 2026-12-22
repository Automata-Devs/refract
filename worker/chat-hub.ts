import { DurableObject } from "cloudflare:workers";

/**
 * One per user (named by user id). Holds that user's open chat tabs as hibernating WebSockets and
 * forwards events the app publishes. It stores nothing: messages live in Postgres.
 */
export class ChatHub extends DurableObject<Record<string, never>> {
  constructor(ctx: DurableObjectState, env: Record<string, never>) {
    super(ctx, env);
    // Keep-alive pings are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/publish" && request.method === "POST") {
      const event = await request.text();
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(event);
        } catch {
          // A tab that went away; the runtime cleans it up.
        }
      }
      return new Response(null, { status: 204 });
    }
    // Someone was banned or signed out: their tabs must ask for a new ticket.
    if (url.pathname === "/close" && request.method === "POST") {
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.close(4001, "Signed out");
        } catch {
          // Already closed.
        }
      }
      return new Response(null, { status: 204 });
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    // A person rarely has more than a few tabs open; cap it so a loop can't pile them up.
    const open = this.ctx.getWebSockets();
    if (open.length >= 20) open[0]?.close(4000, "Too many tabs");
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(): Promise<void> {
    // Browsers only ever send "ping", handled by the auto-response. Ignore anything else.
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, "closing");
    } catch {
      // Already closed.
    }
  }
}
