import type {
  DurableObjectNamespace,
  DurableObjectState,
  Fetcher,
  RateLimit,
  Request,
  Response as WorkerResponse,
  WebSocket as WorkerSocket,
  WebSocketPair as WorkerWebSocketPair,
} from "@cloudflare/workers-types";
import {
  DirectoryRequest,
  TurnCredentials,
  parseSignal,
  type DirectoryResponse,
} from "../../packages/shared/src/net/peerSignaling.ts";
import matchmaking from "../../packages/shared/src/config/matchmaking.json";

declare const Response: typeof WorkerResponse;
declare const WebSocketPair: typeof WorkerWebSocketPair;

const TURN_TTL_SECONDS = 2 * 60 * 60;
const TURN_TIMEOUT_MS = 1500;

type Env = {
  LOBBY_DIRECTORY: DurableObjectNamespace;
  ASSETS: Fetcher;
};
type TurnEnv = {
  TURN_CLIENT_LIMIT: RateLimit;
  TURN_TOTAL_LIMIT: RateLimit;
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
};
type Connection = { id: string; address?: string; supportsTurn?: boolean } & (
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
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: TurnEnv,
  ) {}

  public fetch(request: Request): WorkerResponse {
    const pair = new WebSocketPair();
    const id = crypto.randomUUID();
    this.state.acceptWebSocket(pair[1], [id]);
    pair[1].serializeAttachment({
      id,
      role: "new",
      address: request.headers.get("CF-Connecting-IP") ?? undefined,
    } satisfies Connection);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  public async webSocketMessage(
    socket: WorkerSocket,
    data: string | ArrayBuffer,
  ): Promise<void> {
    const request = DirectoryRequest.safeParse(parseSignal(data));
    if (!request.success) return;
    const connection = socket.deserializeAttachment() as Connection | null;
    if (!connection) return;
    const message = request.data;
    if (connection.role === "new") {
      if (message.type === "enableTurn") {
        socket.serializeAttachment({ ...connection, supportsTurn: true });
      } else if (message.type === "join") {
        await this.join(socket, connection, message.code);
      }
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
      const hostConnection = host.deserializeAttachment() as Connection;
      const turn = hostConnection.supportsTurn
        ? await this.issueTurn(connection.address)
        : undefined;
      if (socket.readyState !== 1) return;
      send(host, {
        type: "offer",
        guest: connection.id,
        sdp: message.sdp,
        turn,
      });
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

  private async join(
    socket: WorkerSocket,
    connection: Connection,
    code?: string,
  ): Promise<void> {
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
        ...connection,
        role: "guest",
        host: host.id,
        offered: false,
        answered: false,
      } satisfies Connection);
      const turn = connection.supportsTurn
        ? await this.issueTurn(connection.address)
        : undefined;
      send(socket, { type: "guest", code: host.code, turn });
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
      ...connection,
      role: "host",
      code,
      open: false,
    } satisfies Connection);
    send(socket, { type: "host", code });
  }

  private async issueTurn(
    address?: string,
  ): Promise<TurnCredentials | undefined> {
    const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = this.env;
    if (!address || !id || !token) return;
    try {
      const client = await this.env.TURN_CLIENT_LIMIT.limit({ key: address });
      if (!client.success) return;
      const total = await this.env.TURN_TOTAL_LIMIT.limit({ key: "io-game" });
      if (!total.success) return;

      const response = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
          redirect: "manual",
          signal: AbortSignal.timeout(TURN_TIMEOUT_MS),
        },
      );
      if (!response.ok) {
        console.warn(
          "Cloudflare TURN credential request failed",
          response.status,
        );
        return;
      }
      const { iceServers } = (await response.json()) as {
        iceServers?: unknown;
      };
      if (Array.isArray(iceServers)) {
        for (const server of iceServers) {
          const turn = TurnCredentials.strip().safeParse(server);
          if (turn.success) return turn.data;
        }
      }
      console.warn("Cloudflare TURN returned no relay credentials");
    } catch {
      console.warn("Cloudflare TURN credentials unavailable");
    }
  }

  private findSocket(id: string): WorkerSocket | undefined {
    return this.state
      .getWebSockets(id)
      .find((socket) => socket.readyState === 1);
  }
}

function send(socket: WorkerSocket, message: DirectoryResponse): void {
  if (socket.readyState === 1) socket.send(JSON.stringify(message));
}
