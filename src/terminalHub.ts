import type { ProbeOutcome, ProbeRow, Snapshot } from "./api.ts";

export const DEFAULT_DIRECT_DOMAINS =
  "gitlab.com,gitee.com,registry.npmmirror.com,mirrors.tuna.tsinghua.edu.cn";

export const PROBE_TARGETS = [
  "github",
  "gitlab",
  "npmjs",
  "npmmirror",
  "pypi",
  "tuna",
] as const;

export function shellPayload(port: string, directList: string): string | null {
  const trimmed = port.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (num < 1 || num > 65535) return null;
  const cleaned = directList
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(",");
  return cleaned ? `${num}|${cleaned}` : String(num);
}

export type ProbeVerdict =
  | "proxy_only"
  | "direct_only"
  | "proxy_faster"
  | "direct_faster"
  | "similar"
  | "direct_ok"
  | "both_failed";

export function probeVerdict(row: ProbeRow): ProbeVerdict {
  const d = row.direct;
  const p = row.proxy;
  if (!p) return d.ok ? "direct_ok" : "both_failed";
  if (!d.ok && p.ok) return "proxy_only";
  if (d.ok && !p.ok) return "direct_only";
  if (!d.ok && !p.ok) return "both_failed";
  const dMs = d.ms ?? 0;
  const pMs = p.ms ?? 0;
  if (pMs > 0 && dMs > 0) {
    if (pMs < dMs * 0.8) return "proxy_faster";
    if (dMs < pMs * 0.8) return "direct_faster";
  }
  return "similar";
}

export function formatOutcome(outcome: ProbeOutcome): string {
  if (outcome.ok) {
    return outcome.ms !== null ? `${outcome.ms} ms` : "OK";
  }
  switch (outcome.reason) {
    case "timeout":
      return "超时";
    case "http_error":
      return `HTTP ${outcome.status}`;
    case "unavailable":
      return "不可用";
    default:
      return "连接失败";
  }
}

export type NpmMismatch = "official_no_proxy" | "mirror_via_proxy" | "review" | "ok";

export function npmMismatch(data: Pick<Snapshot, "npm" | "sources" | "evidence">): NpmMismatch {
  if (data.npm.error || data.npm.rows.some((r) => !r.editable)) return "review";
  const npmSource = data.sources.find((s) => s.tool === "npm");
  if (npmSource?.bypass) return "mirror_via_proxy";
  const npmEvidence = data.evidence.length === 3 ? data.evidence[2] : undefined;
  const hasProxy = data.npm.rows.some((r) => r.key !== "noproxy" && r.value);
  if (npmEvidence?.declared === "official" && !hasProxy) {
    return "official_no_proxy";
  }
  return "ok";
}
