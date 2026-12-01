import { afterEach, expect, mock, spyOn, test } from "bun:test";
import type {
  DurableObjectState,
  WebSocket as WorkerSocket,
} from "@cloudflare/workers-types";
import { LobbyDirectory } from "../../../apps/cloudflare/index.ts";
import type {
  DirectoryRequest,
  DirectoryResponse,
} from "@shared/net/peerSignaling.ts";

function lobby() {
  const sockets = new Map<string, WorkerSocket>();
  const clientLimit = mock(async (_options: { key: string }) => ({
    success: true,
  }));
  const totalLimit = mock(async (_options: { key: string }) => ({
    success: true,
  }));
  const directory = new LobbyDirectory(
    {
      getWebSockets: (id?: string) =>
        id ? [sockets.get(id)].filter(Boolean) : [...sockets.values()],
    } as unknown as DurableObjectState,
    {
      TURN_KEY_ID: "test-turn-key",
      TURN_KEY_API_TOKEN: "test-turn-token",
      TURN_CLIENT_LIMIT: { limit: clientLimit },
      TURN_TOTAL_LIMIT: { limit: totalLimit },
    },
  );
  function connect(address: string) {
    const id = crypto.randomUUID();
    let attachment: unknown = { id, address, role: "new" };
    const messages: DirectoryResponse[] = [];
    const socket = {
      readyState: 1,
      serializeAttachment: (value: unknown) => (attachment = value),
      deserializeAttachment: () => attachment,
      send: (message: string) => messages.push(JSON.parse(message)),
    } as unknown as WorkerSocket;
    sockets.set(id, socket);
    return {
      id,
      messages,
      send: (message: DirectoryRequest) =>
        directory.webSocketMessage(socket, JSON.stringify(message)),
    };
  }
  return { connect, clientLimit, totalLimit };
}

afterEach(() => mock.restore());

test("only supported peers in an open lobby receive distinct TURN credentials", async () => {
  const relay = (number: number) =>
    Response.json({
      iceServers: [
        { urls: ["stun:test"] },
        {
          urls: ["turn:test"],
          username: `peer-${number}`,
          credential: `credential-${number}`,
        },
      ],
    });
  const fetchTurn = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(relay(1))
    .mockResolvedValueOnce(relay(2));
  const { connect, clientLimit, totalLimit } = lobby();
  const host = connect("192.0.2.1");
  await host.send({ type: "enableTurn" });
  await host.send({ type: "join", code: "ABCDE" });
  expect(host.messages).toEqual([{ type: "host", code: "ABCDE" }]);
  expect(fetchTurn).not.toHaveBeenCalled();

  const guest = connect("192.0.2.2");
  await guest.send({ type: "enableTurn" });
  await guest.send({ type: "join", code: "ABCDE" });
  expect(guest.messages[0]?.type).toBe("error");
  expect(fetchTurn).not.toHaveBeenCalled();

  await host.send({ type: "availability", open: true });
  await guest.send({ type: "join", code: "ABCDE" });
  await guest.send({ type: "offer", sdp: "guest SDP" });
  await guest.send({ type: "offer", sdp: "duplicate SDP" });
  expect(guest.messages.at(-1)).toEqual({
    type: "guest",
    code: "ABCDE",
    turn: { username: "peer-1", credential: "credential-1" },
  });
  expect(host.messages.at(-1)).toEqual({
    type: "offer",
    guest: guest.id,
    sdp: "guest SDP",
    turn: { username: "peer-2", credential: "credential-2" },
  });
  expect(fetchTurn).toHaveBeenCalledTimes(2);
  expect(clientLimit.mock.calls).toEqual([
    [{ key: "192.0.2.2" }],
    [{ key: "192.0.2.2" }],
  ]);
  expect(totalLimit).toHaveBeenCalledTimes(2);
});

test("legacy hosts and rate-limited guests retain the direct signaling flow", async () => {
  const fetchTurn = spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("No request expected"),
  );
  const { connect, clientLimit } = lobby();
  clientLimit.mockResolvedValue({ success: false });
  const host = connect("192.0.2.1");
  const guest = connect("192.0.2.2");
  await host.send({ type: "join", code: "ABCDE" });
  await host.send({ type: "availability", open: true });
  await guest.send({ type: "enableTurn" });
  await guest.send({ type: "join", code: "ABCDE" });
  await guest.send({ type: "offer", sdp: "guest SDP" });
  await host.send({ type: "answer", guest: guest.id, sdp: "host SDP" });
  expect(guest.messages).toEqual([
    { type: "guest", code: "ABCDE" },
    { type: "answer", sdp: "host SDP" },
  ]);
  expect(host.messages.at(-1)).toEqual({
    type: "offer",
    guest: guest.id,
    sdp: "guest SDP",
  });
  expect(clientLimit).toHaveBeenCalledTimes(1);
  expect(fetchTurn).not.toHaveBeenCalled();
});
