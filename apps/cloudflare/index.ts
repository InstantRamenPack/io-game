import type {
  DurableObjectNamespace,
  DurableObjectState,
  Fetcher,
  Request,
  Response as WorkerResponse,
  WebSocket as WorkerSocket,
  WebSocketPair as WorkerWebSocketPair,
} from "@cloudflare/workers-types";
import {
  DirectoryRequest,
  parseSignal,
  type DirectoryResponse,
} from "../../packages/shared/src/net/peerSignaling.ts";
import matchmaking from "../../packages/shared/src/config/matchmaking.json";

declare const Response: typeof WorkerResponse;
declare const WebSocketPair: typeof WorkerWebSocketPair;

type Env = { LOBBY_DIRECTORY: DurableObjectNamespace; ASSETS: Fetcher };
type Connection = { id: string } & (
  | { role: "new" }
  | { role: "host"; code: string; open: boolean }
  | { role: "guest"; host: string; offered: boolean; answered: boolean }
);

export default {
  fetch(request: Request, env: Env): Promise<WorkerResponse> | WorkerResponse {
    const url = new URL(request.url);
    if (url.pathname === "/healthz") return new Response("ok");
    if (url.pathname !== "/signal") return env.ASSETS.fetch(request);
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    if (request.headers.get("Origin") !== url.origin) {
      return new Response("Forbidden origin", { status: 403 });
    }
    return env.LOBBY_DIRECTORY.getByName("lobbies").fetch(request);
  },
};

export class LobbyDirectory {
  constructor(private readonly state: DurableObjectState) {}

  public fetch(): WorkerResponse {
    const pair = new WebSocketPair();
    const id = crypto.randomUUID();
    this.state.acceptWebSocket(pair[1], [id]);
    pair[1].serializeAttachment({ id, role: "new" } satisfies Connection);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  public webSocketMessage(
    socket: WorkerSocket,
    data: string | ArrayBuffer,
  ): void {
    const request = DirectoryRequest.safeParse(parseSignal(data));
    if (!request.success) return;
    const connection = socket.deserializeAttachment() as Connection | null;
    if (!connection) return;
    const message = request.data;
    if (connection.role === "new" && message.type === "join") {
      this.join(socket, connection.id, message.code);
    } else if (connection.role === "host" && message.type === "availability") {
      socket.serializeAttachment({ ...connection, open: message.open });
    } else if (
      connection.role === "guest" &&
      message.type === "offer" &&
      !connection.offered
    ) {
      const host = this.findSocket(connection.host);
      if (!host) {
        send(socket, {
          type: "error",
          message: "The lobby host disconnected.",
        });
        return;
      }
      socket.serializeAttachment({ ...connection, offered: true });
      send(host, { type: "offer", guest: connection.id, sdp: message.sdp });
    } else if (
      connection.role === "host" &&
      (message.type === "answer" || message.type === "decline")
    ) {
      const guest = this.findSocket(message.guest);
      const other = guest?.deserializeAttachment() as Connection | undefined;
      if (
        !guest ||
        other?.role !== "guest" ||
        other.host !== connection.id ||
        !other.offered ||
        other.answered
      )
        return;
      guest.serializeAttachment({ ...other, answered: true });
      send(
        guest,
        message.type === "answer"
          ? { type: "answer", sdp: message.sdp }
          : {
              type: "error",
              message: "The lobby could not accept the connection.",
            },
      );
    }
  }

  private join(socket: WorkerSocket, id: string, code?: string): void {
    const connections = this.state
      .getWebSockets()
      .filter((peer) => peer.readyState === 1)
      .map((peer) => peer.deserializeAttachment() as Connection);
    const hosts = connections.filter((peer) => peer.role === "host");
    const host = hosts.find((peer) => (code ? peer.code === code : peer.open));
    if (host) {
      if (!host.open) {
        send(socket, {
          type: "error",
          message: `Lobby ${host.code} is unavailable or full.`,
        });
        return;
      }
      socket.serializeAttachment({
        id,
        role: "guest",
        host: host.id,
        offered: false,
        answered: false,
      } satisfies Connection);
      send(socket, { type: "guest", code: host.code });
      return;
    }
    if (!code) {
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWYZ";
      do {
        const bytes = crypto.getRandomValues(
          new Uint8Array(matchmaking.codeLength),
        );
        code = Array.from(
          bytes,
          (byte) => alphabet[byte % alphabet.length],
        ).join("");
      } while (hosts.some((peer) => peer.code === code));
    }
    socket.serializeAttachment({
      id,
      role: "host",
      code,
      open: false,
    } satisfies Connection);
    send(socket, { type: "host", code });
  }

  private findSocket(id: string): WorkerSocket | undefined {
    return this.state
      .getWebSockets(id)
      .find((socket) => socket.readyState === 1);
  }
}

function send(socket: WorkerSocket, message: DirectoryResponse): void {
  socket.send(JSON.stringify(message));
}
