import type { ProbeOutcome } from "./api.ts";

import type { Translate } from "./i18n.ts";
import routes from "./publicRoutes.json" with { type: "json" };

export const PUBLIC_ROUTES = routes;


export function publicRouteRequest(
  tool: string,
  key: string,
  value: string | null,
): boolean {
  if (tool === "uv") return key === "public-source" && value === null;
  if (tool === "pnpm") return false;
  if (tool === "git" && !routes.git.includes(key)) return false;
  if (tool === "shell") return value === null && ["pwsh", "powershell", "gitbash"].includes(key);
  if (tool === "clash") return false;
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

// A changed React key drops both rendered rows and pending state updates.
export function probeKey(revision: number, port: string) {
  return `${revision}:${port}`;
}

export function formatOutcome(outcome: ProbeOutcome, t: Translate): string {
  switch (outcome.reason) {
    case "ok":
    case "redirect":
    case "http_error":
      return `HTTP ${outcome.status}` + (outcome.ms === null ? "" : ` · ${outcome.ms} ms`);
    case "timeout": return t("超时");
    case "unavailable": return t("不可用");
    default: return t("连接失败");
  }
}
