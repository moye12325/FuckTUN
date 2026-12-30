import type { ProbeOutcome, ProbeRow, Snapshot } from "./api.ts";

import routes from "./publicRoutes.json" with { type: "json" };

export const PUBLIC_ROUTES = routes;
export const ROUTE_HOSTS = [...routes.git, ...routes.sources];

export function publicRouteRequest(
  tool: string,
  key: string,
  value: string | null,
): boolean {
  if (tool === "uv") return key === "public-source" && value === null;
  if (tool === "pnpm") return false;
  if (tool === "git" && !routes.git.includes(key)) return false;
  if (tool === "shell") {
    if (value === null) return true;
    const [port, ids] = value.split("|");
    return shellPayload(port, ids ? ids.split(",") : []) === value;
  }
  if (tool === "clash") {
    return (
      ROUTE_HOSTS.includes(key) &&
      (value === "DIRECT" || /^#[1-9][0-9]*$/.test(value ?? ""))
    );
  }
  if (tool === "npm" && key === "noproxy" && value !== null) {
    return value.split(",").every((item) => routes.npm.includes(item.trim()));
  }
  if (value === null || (tool === "git" && value === "")) return true;
  const prefix = "http://127.0.0.1:";
  const port = value.slice(prefix.length);
  return (
    value.startsWith(prefix) &&
    /^\d+$/.test(port) &&
    Number(port) > 0 &&
    Number(port) <= 65535
  );
}

export const DIRECT_PRESETS = {
  gitlab: "gitlab.com",
  gitee: "gitee.com",
  npmmirror: "registry.npmmirror.com",
  tuna: "mirrors.tuna.tsinghua.edu.cn",
} as const;

export const PROBE_TARGETS = [
  "github",
  "gitlab",
  "npmjs",
  "npmmirror",
  "pypi",
  "tuna",
] as const;

export function shellPayload(port: string, ids: readonly string[]): string | null {
  const trimmed = port.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (num < 1 || num > 65535) return null;
  if (new Set(ids).size !== ids.length || ids.some((id) => !Object.hasOwn(DIRECT_PRESETS, id))) return null;
  return ids.length ? `${num}|${ids.join(",")}` : String(num);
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
