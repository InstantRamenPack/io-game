import type { LobbyStateMessage } from "@shared/net/protocol.ts";

export type LobbyPhase =
  | { kind: "playground" }
  | { kind: "waiting" }
  | { kind: "countdown"; endsAtMs: number }
  | { kind: "running"; startedAtMs: number };

/** Converts the legacy wire timestamps into a lifecycle once at the boundary. */
export function getLobbyPhase(
  state: LobbyStateMessage | undefined,
): LobbyPhase {
  if (!state?.inLobby) return { kind: "playground" };
  if (state.startedAtMs != null)
    return { kind: "running", startedAtMs: state.startedAtMs };
  if (state.countdownEndsAtMs != null)
    return { kind: "countdown", endsAtMs: state.countdownEndsAtMs };
  return { kind: "waiting" };
}
