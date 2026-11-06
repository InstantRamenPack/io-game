export type ParsedChatCommand = {
  command: string;
  args: string[];
};

export function tokenizeChatCommandArguments(input: string): string[] | null {
  const tokens: string[] = [];
  let current = "";
  let state: "text" | "quoted" | "escaped_text" | "escaped_quoted" = "text";

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index] ?? "";

    if (state === "escaped_text" || state === "escaped_quoted") {
      current += char;
      state = state === "escaped_quoted" ? "quoted" : "text";
      continue;
    }

    if (char === "\\") {
      state = state === "quoted" ? "escaped_quoted" : "escaped_text";
      continue;
    }

    if (char === '"') {
      state = state === "quoted" ? "text" : "quoted";
      continue;
    }

    if (state === "text" && /\s/.test(char)) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (state !== "text") {
    return null;
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  return tokens;
}

export function parseChatCommand(input: string): ParsedChatCommand | null {
  const tokens = tokenizeChatCommandArguments(input);
  if (!tokens || tokens.length === 0) {
    return null;
  }

  const command = tokens[0]?.toLowerCase();
  if (!command) {
    return null;
  }

  return {
    command,
    args: tokens.slice(1),
  };
}
