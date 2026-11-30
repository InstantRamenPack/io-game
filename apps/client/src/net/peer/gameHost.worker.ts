import { loadBrowserGameConfig } from "@client/config/loadBrowserGameConfig.ts";
import type {
  CloseHandler,
  MessageHandler,
  NetworkServerLike,
  OpenHandler,
} from "@server/net/NetworkServerLike.ts";
import { GameServer } from "@server/server/GameServer.ts";

type HostCommand =
  | { type: "connect"; id: string; port: MessagePort; code?: string }
  | { type: "disconnect"; id: string };

const config = loadBrowserGameConfig();
const encoder = new TextEncoder();
const clients = new Map<string, { port: MessagePort; code?: string }>();
const openHandlers: OpenHandler[] = [];
const messageHandlers: MessageHandler[] = [];
const closeHandlers: CloseHandler[] = [];
const network: NetworkServerLike = {
  onOpen: (handler) => openHandlers.push(handler),
  onMessage: (handler) => messageHandlers.push(handler),
  onClose: (handler) => closeHandlers.push(handler),
  send: (id, payload) => clients.get(id)?.port.postMessage(payload),
  broadcast: (payload) => {
    for (const { port } of clients.values()) port.postMessage(payload);
  },
  disconnect: (id, reason) => {
    clients.get(id)?.port.postMessage({ type: "close", reason });
    disconnect(id);
  },
};

function disconnect(id: string): void {
  const client = clients.get(id);
  if (!client) return;
  clients.delete(id);
  client.port.close();
  for (const handler of closeHandlers) handler(id);
}

const game = new GameServer(config, network, {
  getPeerLobbyCode: (id) => clients.get(id)?.code,
});

self.addEventListener("message", (event: MessageEvent<HostCommand>) => {
  const command = event.data;
  if (command.type === "disconnect") {
    disconnect(command.id);
    if (clients.size === 0) game.stop();
    return;
  }
  const { id, port, code } = command;
  clients.set(id, { port, code });
  port.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (typeof data !== "string" && !(data instanceof Uint8Array)) return;
    const size =
      typeof data === "string" ? encoder.encode(data).length : data.length;
    if (size > config.network.maxPacketBytes) {
      network.disconnect(id, "packet_too_large");
      return;
    }
    for (const handler of messageHandlers) handler(id, data);
  };
  for (const handler of openHandlers) handler(id);
  game.start();
});
