import { COMPAT_HASH } from "@shared/config/compatManifest.ts";
import { matchmakingConfig } from "@shared/config/gameplayConfig.ts";
import {
  encodeClientToServerMessage,
  encodeServerToClientMessage,
  parseServerToClientMessage,
  type LobbyActionMessage,
  type LobbyStateMessage,
} from "@shared/net/protocol.ts";
import {
  DirectoryRequest,
  DirectoryResponse,
  parseSignal,
  type TurnCredentials,
} from "@shared/net/peerSignaling.ts";
import { DirectPeer } from "@client/net/peer/DirectPeer.ts";
import type { ConnectOptions, GameConnection } from "@client/net/WsClient.ts";

const CONNECT_TIMEOUT_MS = 20_000;
const encoder = new TextEncoder();
type WorkerEndpoint = { id: string; port: MessagePort };
type HostRoom = {
  role: "host";
  code: string;
  advertised?: boolean;
  peers: Map<string, DirectPeer>;
};
type GuestRoom = {
  role: "guest";
  code: string;
  peer: DirectPeer;
  active: boolean;
};

export class PeerGameConnection extends EventTarget implements GameConnection {
  public readyState: number = WebSocket.CONNECTING;
  public binaryType: BinaryType = "arraybuffer";
  private readonly worker = new Worker(
    new URL("./gameHost.worker.ts", import.meta.url),
    { type: "module" },
  );
  private readonly hello: Uint8Array;
  private local?: WorkerEndpoint;
  private nextEndpointId = 0;
  private readonly onPageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) this.close();
  };
  private signal?: WebSocket;
  private room?: HostRoom | GuestRoom;
  private timeout?: ReturnType<typeof setTimeout>;
  private inLobby = false;
  private leaving = false;

  constructor(
    private readonly signalUrl: string,
    { playerName, preview, compatHash = COMPAT_HASH }: ConnectOptions,
  ) {
    super();
    this.hello = encodeClientToServerMessage({
      t: "hello",
      compatHash,
      ...(playerName === undefined ? {} : { playerName }),
      ...(preview === undefined ? {} : { preview }),
    });
    this.worker.addEventListener("error", (event) => {
      console.error("Game worker failed", event);
      this.dispatchEvent(new Event("error"));
      this.close();
    });
    window.addEventListener("pagehide", this.onPageHide);
    this.openLocal(false);
    queueMicrotask(() => {
      if (this.readyState !== WebSocket.CONNECTING) return;
      this.readyState = WebSocket.OPEN;
      this.dispatchEvent(new Event("open"));
    });
  }

  public send(data: string | Uint8Array<ArrayBuffer>): void {
    const room = this.room;
    if (room?.role === "guest" && room.active) {
      room.peer.send(typeof data === "string" ? encoder.encode(data) : data);
    } else {
      this.local?.port.postMessage(data);
    }
  }

  public handleLobbyAction(action: LobbyActionMessage): boolean {
    if (action.action === "start") return false;
    if (action.action === "leave") {
      if (this.timeout !== undefined && !this.inLobby) {
        this.resetRoom();
        return true;
      }
      this.leaving = this.room !== undefined;
      return false;
    }
    if (this.inLobby) {
      this.systemMessage(`Already in lobby ${this.room?.code}.`);
      return true;
    }
    if (this.timeout !== undefined) return true;

    const request = DirectoryRequest.safeParse({
      type: "join",
      ...(action.action === "joinByCode" ? { code: action.lobbyCode } : {}),
    });
    if (!request.success) {
      this.systemMessage("Enter a valid lobby code.");
      return true;
    }
    this.resetRoom();

    const socket = new WebSocket(this.signalUrl);
    this.signal = socket;
    this.timeout = setTimeout(() => {
      this.joinFailed(
        this.room?.role === "guest"
          ? "Could not connect to the lobby host."
          : "The lobby directory did not respond.",
      );
    }, CONNECT_TIMEOUT_MS);
    socket.addEventListener("open", () => {
      if (this.signal !== socket) return;
      this.sendSignal({ type: "enableTurn" });
      this.sendSignal(request.data);
    });
    socket.addEventListener("message", ({ data }) => {
      if (this.signal !== socket) return;
      const message = DirectoryResponse.safeParse(parseSignal(data));
      if (message.success) void this.handleSignal(message.data);
    });
    socket.addEventListener("close", () => {
      if (this.signal !== socket) return;
      this.signal = undefined;
      if (this.timeout !== undefined) {
        this.joinFailed("The lobby directory disconnected.");
      }
    });
    return true;
  }

  public receiveLobbyState(state: LobbyStateMessage): void {
    this.inLobby = state.inLobby;
    if (this.room?.role === "host") {
      const open = state.inLobby && state.playerCount < state.maxPlayers;
      if (this.room.advertised !== open) {
        this.room.advertised = open;
        this.sendSignal({ type: "availability", open });
      }
      if (state.inLobby) this.clearTimeout();
    }
    if (this.leaving && !state.inLobby) this.resetRoom();
  }

  public close(): void {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSED;
    window.removeEventListener("pagehide", this.onPageHide);
    this.resetRoom();
    this.local?.port.close();
    this.worker.terminate();
    this.dispatchEvent(new Event("close"));
  }

  private async handleSignal(message: DirectoryResponse): Promise<void> {
    if (message.type === "error") {
      this.joinFailed(message.message);
    } else if (message.type === "host" && !this.room) {
      this.room = { role: "host", code: message.code, peers: new Map() };
      this.send(
        new Uint8Array(
          encodeClientToServerMessage({
            t: "lobby",
            action: "joinByCode",
            lobbyCode: message.code,
          }),
        ),
      );
    } else if (message.type === "guest" && !this.room) {
      await this.connectToHost(message.code, message.turn);
    } else if (message.type === "offer" && this.room?.role === "host") {
      await this.connectGuest(
        this.room,
        message.guest,
        message.sdp,
        message.turn,
      );
    } else if (message.type === "answer" && this.room?.role === "guest") {
      const room = this.room;
      try {
        await room.peer.acceptAnswer(message.sdp);
      } catch {
        if (this.room === room)
          this.joinFailed("Could not connect to the lobby host.");
      }
    }
  }

  private async connectToHost(
    code: string,
    turn?: TurnCredentials,
  ): Promise<void> {
    let room: GuestRoom | undefined;
    try {
      const peer = new DirectPeer(
        () => peer.send(this.hello),
        (data) => {
          if (!room || this.room !== room) return;
          if (!room.active) {
            const message = parseServerToClientMessage(data);
            if (message?.t === "error") {
              this.joinFailed(
                message.message === "name_taken"
                  ? "That name is already in use in this lobby."
                  : "The lobby could not accept the connection.",
              );
              return;
            }
            if (message?.t !== "welcome") return;
            room.active = true;
            this.clearTimeout();
            this.closeSignal();
            if (this.local) this.detach(this.local);
            this.local = undefined;
          }
          this.deliver(data);
        },
        () => {
          if (!room || this.room !== room) return;
          this.joinFailed(
            room.active
              ? "The lobby host disconnected."
              : "Could not connect to the lobby host.",
          );
        },
        turn,
      );
      room = { role: "guest", code, peer, active: false };
      this.room = room;
      const sdp = await peer.offer();
      if (this.room === room) this.sendSignal({ type: "offer", sdp });
    } catch {
      if (this.room === room && this.timeout !== undefined) {
        this.joinFailed("Could not connect to the lobby host.");
      }
    }
  }

  private async connectGuest(
    room: HostRoom,
    guest: string,
    offer: string,
    turn?: TurnCredentials,
  ): Promise<void> {
    if (
      room.peers.size >= matchmakingConfig.maxPlayers - 1 ||
      room.peers.has(guest)
    ) {
      this.sendSignal({ type: "decline", guest });
      return;
    }
    let endpoint: WorkerEndpoint | undefined;
    const timer = setTimeout(() => peer.close(), CONNECT_TIMEOUT_MS);
    let peer: DirectPeer;
    try {
      peer = new DirectPeer(
        () => {
          clearTimeout(timer);
          endpoint = this.attach(room.code);
          endpoint.port.onmessage = ({ data }) => {
            if (data instanceof Uint8Array) peer.send(data);
            else if (typeof data === "string") peer.send(encoder.encode(data));
            else setTimeout(() => peer.close(), 100);
          };
        },
        (data) => endpoint?.port.postMessage(data),
        () => {
          clearTimeout(timer);
          room.peers.delete(guest);
          if (endpoint) this.detach(endpoint);
        },
        turn,
      );
    } catch {
      clearTimeout(timer);
      this.sendSignal({ type: "decline", guest });
      return;
    }
    room.peers.set(guest, peer);
    try {
      const sdp = await peer.answer(offer);
      if (this.room === room) this.sendSignal({ type: "answer", guest, sdp });
    } catch {
      if (this.room === room) this.sendSignal({ type: "decline", guest });
      peer.close();
    }
  }

  private openLocal(sendHello: boolean): void {
    const local = this.attach();
    this.local = local;
    local.port.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (this.local !== local) return;
      if (typeof data === "string" || data instanceof Uint8Array)
        this.deliver(data);
      else this.close();
    };
    if (sendHello) local.port.postMessage(this.hello);
  }

  private attach(code?: string): WorkerEndpoint {
    const id = String(++this.nextEndpointId);
    const { port1, port2 } = new MessageChannel();
    this.worker.postMessage({ type: "connect", id, code, port: port2 }, [
      port2,
    ]);
    return { id, port: port1 };
  }

  private detach({ id, port }: WorkerEndpoint): void {
    port.close();
    this.worker.postMessage({ type: "disconnect", id });
  }

  private resetRoom(): void {
    this.clearTimeout();
    this.closeSignal();
    const room = this.room;
    this.room = undefined;
    this.inLobby = false;
    this.leaving = false;
    if (room?.role === "host") {
      for (const peer of room.peers.values()) peer.close();
    } else if (room?.role === "guest") {
      room.peer.close();
      if (room.active && this.readyState === WebSocket.OPEN)
        this.openLocal(true);
    }
  }

  private joinFailed(message: string): void {
    this.resetRoom();
    this.systemMessage(message);
  }

  private sendSignal(message: DirectoryRequest): void {
    if (this.signal?.readyState === WebSocket.OPEN)
      this.signal.send(JSON.stringify(message));
  }

  private closeSignal(): void {
    const socket = this.signal;
    this.signal = undefined;
    socket?.close();
  }

  private clearTimeout(): void {
    clearTimeout(this.timeout);
    this.timeout = undefined;
  }

  private systemMessage(text: string): void {
    this.deliver(
      encodeServerToClientMessage({ t: "chat", kind: "system", text }),
    );
  }

  private deliver(payload: string | Uint8Array): void {
    this.dispatchEvent(new MessageEvent("message", { data: payload }));
  }
}
