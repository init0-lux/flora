const controlCharacters = /[^\S \n\t]|[\p{Cc}\p{Cf}]/gu;

export function escapeControls(text: string) {
  return text.replace(controlCharacters, (character) => {
    if (character === "\n" || character === "\t") return character;
    const hex = character.codePointAt(0)!.toString(16).toUpperCase();
    return hex.length > 4 ? "\\u{" + hex + "}" : "\\u" + hex.padStart(4, "0");
  });
}

export function parsesJson(text: string) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

// Validate the structure first, then reindent source tokens without rewriting their values.
export function formatJson(text: string) {
  const tokens =
    text.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g) ?? [];
  let depth = 0;
  const line = () => "\n" + "  ".repeat(depth);
  return tokens
    .map((token, index) => {
      const previous = tokens[index - 1];
      if (token === "}" || token === "]") {
        depth--;
        return previous === "{" || previous === "[" ? token : line() + token;
      }
      const prefix =
        previous === "," || previous === "{" || previous === "[" ? line() : "";
      if (token === "{" || token === "[") depth++;
      return prefix + token + (token === ":" ? " " : "");
    })
    .join("");
}

export function csvCell(value: string | number) {
  let text = String(value);
  if (
    typeof value === "string" &&
    !/^-?\d+(?:\.\d+)?$/.test(text) &&
    /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text)
  ) {
    text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}
