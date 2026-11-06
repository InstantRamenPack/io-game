import { expect, test } from "bun:test";
import {
  parseChatCommand,
  tokenizeChatCommandArguments,
} from "@shared/chat/commandParser.ts";

test.each([
  ['give "two words" item', ["give", "two words", "item"]],
  ['say "escaped \\"quote\\""', ["say", 'escaped "quote"']],
  ["say escaped\\ space", ["say", "escaped space"]],
  ['say "slash\\\\inside"', ["say", "slash\\inside"]],
  ['say "open', null],
  ["say trailing\\", null],
  ['say "trailing\\', null],
  ['  say  "" ', ["say"]],
] as const)(
  "argument scanning preserves quoting and escaping: %s",
  (input, expected) => {
    expect(tokenizeChatCommandArguments(input)).toEqual(
      expected === null ? null : [...expected],
    );
  },
);

test("command parsing lowercases only the command and preserves quoted names", () => {
  expect(parseChatCommand('GIVE "Player One" MEDKIT')).toEqual({
    command: "give",
    args: ["Player One", "MEDKIT"],
  });
});
