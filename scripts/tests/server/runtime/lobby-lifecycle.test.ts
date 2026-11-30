import { expect, spyOn, test } from "bun:test";
import { GameServer } from "@server/server/GameServer.ts";
import type { GameInstanceRuntime } from "@server/server/matchmaking/GameInstanceRuntime.ts";
import { Player } from "@server/entities/Player.ts";
import { GameConfig } from "@shared/config/GameConfig.ts";
import { matchmakingConfig } from "@shared/config/gameplayConfig.ts";
import {
  encodeClientToServerMessage,
  parseServerToClientMessage,
  type LobbyStateMessage,
} from "@shared/net/protocol.ts";
import { FakeNetworkServer } from "@tests/helpers/fakeNetwork.ts";

function harness(getPeerLobbyCode?: (id: string) => string | undefined) {
  const network = new FakeNetworkServer();
  const config = new GameConfig();
  const server = new GameServer(config, network, { getPeerLobbyCode });
  const internal = server as unknown as {
    handleRawMessage(id: string, payload: Uint8Array): void;
    activeRuntimeByClientId: Map<string, GameInstanceRuntime>;
  };
  const send = (
    id: string,
    message: Parameters<typeof encodeClientToServerMessage>[0],
  ) => internal.handleRawMessage(id, encodeClientToServerMessage(message));
  const messages = (id: string) =>
    network.sent
      .filter((packet) => packet.clientId === id)
      .map((packet) => parseServerToClientMessage(packet.data));
  return {
    server,
    network,
    send,
    messages,
    connect(id: string) {
      send(id, { t: "hello", compatHash: config.compatHash, playerName: id });
    },
    lobby(id: string): LobbyStateMessage {
      const state = messages(id).findLast(
        (message) => message?.t === "lobby_state",
      );
      if (state?.t !== "lobby_state") throw new Error("Missing lobby state");
      return state;
    },
    runtime(id: string): GameInstanceRuntime {
      const runtime = internal.activeRuntimeByClientId.get(id);
      if (!runtime) throw new Error("Missing runtime");
      return runtime;
    },
  };
}

test("countdown cancels below two players and restarts with a fresh deadline", () => {
  const now = spyOn(Date, "now").mockReturnValue(1000);
  try {
    const h = harness();
    h.connect("alpha");
    h.connect("bravo");
    h.send("alpha", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
    expect(h.lobby("alpha").countdownEndsAtMs).toBeNull();
    h.send("bravo", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
    expect(h.lobby("alpha").countdownEndsAtMs).toBe(
      1000 + matchmakingConfig.startCountdownMs,
    );
    h.server.onDisconnect("bravo");
    expect(h.lobby("alpha").countdownEndsAtMs).toBeNull();
    now.mockReturnValue(2000);
    h.connect("charlie");
    h.send("charlie", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
    expect(h.lobby("alpha").countdownEndsAtMs).toBe(
      2000 + matchmakingConfig.startCountdownMs,
    );
    now.mockReturnValue(2000 + matchmakingConfig.startCountdownMs);
    h.server.tick();
    expect(h.lobby("alpha").startedAtMs).toBe(
      2000 + matchmakingConfig.startCountdownMs,
    );
    expect(h.lobby("alpha").countdownEndsAtMs).toBeNull();
    expect(h.runtime("alpha")).toBe(h.runtime("charlie"));
    expect(h.runtime("alpha").world.kind).toBe("gameplay");
  } finally {
    now.mockRestore();
  }
});

test("manual start and late joins migrate once and retain player names", () => {
  const h = harness();
  h.connect("alpha");
  h.send("alpha", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
  h.send("alpha", { t: "lobby", action: "start" });
  const runtime = h.runtime("alpha");
  const count = h
    .messages("alpha")
    .filter((message) => message?.t === "welcome").length;
  h.send("alpha", { t: "lobby", action: "start" });
  h.server.tick();
  expect(h.runtime("alpha")).toBe(runtime);
  expect(
    h.messages("alpha").filter((message) => message?.t === "welcome"),
  ).toHaveLength(count);
  h.connect("bravo");
  h.send("bravo", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
  expect(h.runtime("bravo")).toBe(runtime);
  expect(runtime.getPlayerName("bravo")).toBe("bravo");
  expect(h.lobby("bravo").countdownEndsAtMs).toBeNull();
});

test("match completion is broadcast once across repeated ticks", () => {
  const h = harness();
  h.connect("alpha");
  h.send("alpha", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
  h.send("alpha", { t: "lobby", action: "start" });
  const complete = spyOn(h.runtime("alpha"), "isGameComplete").mockReturnValue(
    true,
  );
  try {
    h.server.tick();
    h.server.tick();
    h.server.tick();
    expect(
      h.messages("alpha").filter((message) => message?.t === "game_complete"),
    ).toHaveLength(1);
  } finally {
    complete.mockRestore();
  }
});

test("failed matches release queue membership and permit an explicit rejoin", () => {
  const h = harness();
  h.connect("alpha");
  h.send("alpha", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });
  h.send("alpha", { t: "lobby", action: "start" });
  const runtime = h.runtime("alpha");
  for (const player of runtime.world.entities.queryInstances(Player)) {
    player.hp = 0;
    player.alive = false;
  }
  h.server.tick();
  h.server.tick();
  expect(
    h.messages("alpha").filter((message) => message?.t === "game_over"),
  ).toHaveLength(1);
  expect(h.lobby("alpha").inLobby).toBe(false);
  h.send("alpha", { t: "lobby", action: "joinByCode", lobbyCode: "FGHJK" });
  expect(h.lobby("alpha").inLobby).toBe(true);
  expect(h.lobby("alpha").startedAtMs).toBeNull();
  expect(h.runtime("alpha").world.kind).toBe("lobby");
  expect(h.runtime("alpha").getPlayerName("alpha")).toBe("alpha");
});

test("the host admits peers only to their assigned lobby and owns match start", () => {
  const assigned = new Map([
    ["bravo", "ABCDE"],
    ["charlie", "MISSING"],
  ]);
  const h = harness((id) => assigned.get(id));
  h.connect("alpha");
  h.send("alpha", { t: "lobby", action: "joinByCode", lobbyCode: "ABCDE" });

  h.connect("bravo");
  expect(h.lobby("bravo")).toMatchObject({
    lobbyCode: "ABCDE",
    playerCount: 2,
    isHost: false,
  });
  h.send("bravo", { t: "lobby", action: "joinByCode", lobbyCode: "FGHJK" });
  h.send("bravo", { t: "lobby", action: "start" });
  expect(h.lobby("bravo").lobbyCode).toBe("ABCDE");
  expect(h.lobby("alpha").startedAtMs).toBeNull();

  h.connect("charlie");
  expect(h.messages("charlie")).toEqual([
    { t: "error", message: "lobby_unavailable" },
  ]);
  h.send("alpha", { t: "lobby", action: "start" });
  expect(h.runtime("bravo")).toBe(h.runtime("alpha"));
  expect(h.runtime("bravo").world.kind).toBe("gameplay");
});
