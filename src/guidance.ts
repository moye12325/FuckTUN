import type { Snapshot } from "./api.ts";
type State = Pick<Snapshot, "git" | "history" | "rev">;
type GitSetting =
  | { kind: "unknown" | "unset" | "inherited" | "direct" }
  | { kind: "loopback"; value: string };
// Describe host declarations, not traffic. Even an explicit bypass can be overridden in a project.
export function gitSetting(
  data: State,
  host: "github.com" | "gitlab.com",
): GitSetting {
  const { rows, error } = data.git;
  const matches = rows.filter((r) => r.key === host);
  if (error || matches.length > 1) return { kind: "unknown" };
  const row = matches[0];
  if (!row) {
    const global = rows.filter((r) => r.key === "*");
    if (
      global.length > 1 ||
      rows.some(
        (r) =>
          r.key !== "*" &&
          !r.editable &&
          r.key !== "github.com" &&
          r.key !== "gitlab.com",
      )
    )
      return { kind: "unknown" };
    if (!global.length) return { kind: "unset" };
    if (global[0].value === "") return { kind: "inherited" };
    return local(global[0].value) ? { kind: "inherited" } : { kind: "unknown" };
  }
  if (!row.editable) return { kind: "unknown" };
  if (row.value === "") return { kind: "direct" };
  return local(row.value)
    ? { kind: "loopback", value: row.value }
    : { kind: "unknown" };
}
function local(value: string) {
  const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(value);
  return match && Number(match[1]) <= 65535;
}
export type Receipt = {
  rev: number;
  canUndo: boolean;
  saved: boolean;
  expected: string;
};
export function receiptFor(
  data: State | undefined,
  matched: boolean,
  expected: string,
): Receipt | undefined {
  if (!data) return;
  const row = gitSetting(data, "github.com");
  return {
    rev: data.rev,
    expected,
    canUndo: data.history[0] === "git · github.com",
    saved:
      matched &&
      (expected === ""
        ? row.kind === "direct"
        : row.kind === "loopback" && row.value === expected),
  };
}
export function receiptStatus(
  receipt: Receipt,
  check: { rev: number; values: string[] } | undefined,
  rev: number,
) {
  if (receipt.rev !== rev) return "stale";
  if (!receipt.saved) return "unknown";
  if (check?.rev !== rev) return "idle";
  const result = check.values[0];
  return check.values.length === 3 &&
    (result === "match" || result === "mismatch" || result === "blocked")
    ? result
    : "unknown";
}

type Entry = Snapshot["info"];
export function verifiedEntry(port: string, entry: Entry) {
  return entry.online && entry.port !== null && port === String(entry.port);
}
// Compare declarations only. Never probe an arbitrary port from a config file.
export function portFinding(setting: GitSetting, entry: Entry) {
  if (setting.kind !== "loopback") return null;
  const port = Number(setting.value.split(":").pop());
  if (!entry.port) return { kind: "unknown", port } as const;
  if (entry.port !== port) return { kind: "different", port } as const;
  return entry.online ? null : ({ kind: "offline", port } as const);
}
export function receiptNext(
  receipt: Receipt,
  status: ReturnType<typeof receiptStatus>,
  entry: Entry,
) {
  if (!receipt.saved || (status !== "idle" && status !== "match"))
    return "review";
  if (
    receipt.expected &&
    !verifiedEntry(receipt.expected.split(":").pop() ?? "", entry)
  )
    return "port";
  return "retry";
}
