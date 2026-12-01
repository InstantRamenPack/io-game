import { z } from "zod";

export const MAX_SIGNAL_BYTES = 24_000;
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{4,12}$/);
const id = z.uuid();
const sdp = z.string().min(1).max(20_000);

export const TurnCredentials = z.strictObject({
  username: z.string().min(1).max(256),
  credential: z.string().min(1).max(256),
});
export type TurnCredentials = z.infer<typeof TurnCredentials>;

export const DirectoryRequest = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("enableTurn") }),
  z.strictObject({ type: z.literal("join"), code: code.optional() }),
  z.strictObject({ type: z.literal("availability"), open: z.boolean() }),
  z.strictObject({ type: z.literal("offer"), sdp }),
  z.strictObject({ type: z.literal("answer"), guest: id, sdp }),
  z.strictObject({ type: z.literal("decline"), guest: id }),
]);

export const DirectoryResponse = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("host"), code }),
  z.strictObject({
    type: z.literal("guest"),
    code,
    turn: TurnCredentials.optional(),
  }),
  z.strictObject({
    type: z.literal("offer"),
    guest: id,
    sdp,
    turn: TurnCredentials.optional(),
  }),
  z.strictObject({ type: z.literal("answer"), sdp }),
  z.strictObject({ type: z.literal("error"), message: z.string().max(120) }),
]);

export type DirectoryRequest = z.infer<typeof DirectoryRequest>;
export type DirectoryResponse = z.infer<typeof DirectoryResponse>;

export function parseSignal(data: unknown): unknown {
  if (typeof data !== "string" || data.length > MAX_SIGNAL_BYTES) return;
  try {
    return JSON.parse(data);
  } catch {
    return;
  }
}
