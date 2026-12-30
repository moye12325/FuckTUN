export type DirectBook = {
  count: number;
  saved: number;
  imported: boolean;
  blocked: boolean;
};

export function directRequest(
  book: DirectBook,
  rev: number,
  key: string,
  value: string | null,
) {
  if (book.blocked) return null;
  if (value === null) {
    const save = key === "save" && book.imported && book.count > 0;
    const clear = key === "clear" && !book.imported && book.saved > 0;
    if (!save && !clear) return null;
  } else {
    if (!["git", "pwsh", "powershell", "gitbash"].includes(key)) return null;
    const line = Number(value);
    if (
      !Number.isInteger(line) ||
      String(line) !== value ||
      line < 1 ||
      line > book.count ||
      line > 64
    )
      return null;
  }
  return { tool: "routes", rev, key, value };
}
