import { directRequest, type DirectBook } from "./routeBook";
import { publicRouteRequest } from "./terminalHub";
import type { ProjectReport } from "./project.ts";
import { invoke } from "@tauri-apps/api/core";
import type { EvidenceRow } from "./evidence.ts";
export type Row = { key: string; value: string; editable: boolean };
export type Source = { rows: Row[]; error: string };
export type Tool = "git" | "npm" | "pip" | "conda" | "cargo" | "yarn" | "shell";
export type ManagedStatus = {
  managed: boolean;
  port: number | null;
  noProxyCount: number;
  corrupted: boolean;
};
export type ShellEntry = {
  id: "pwsh" | "powershell" | "gitbash" | "cmd";
  name: string;
  installed: boolean;
  profileFile: string;
  editable: boolean;
  status: ManagedStatus;
};
export type ProbeOutcome = {
  ok: boolean;
  status: number;
  ms: number | null;
  reason:
    | "ok"
    | "redirect"
    | "timeout"
    | "connect_error"
    | "http_error"
    | "unavailable";
};
export type ProbeRow = {
  id: string;
  label: string;
  direct: ProbeOutcome;
  proxy: ProbeOutcome | null;
};
export type Snapshot = Record<Exclude<Tool, "shell">, Source> & {
  lab_routes: import("./labBaseline").LabScan["routes"];
  evidence: EvidenceRow[];
  shells: ShellEntry[];
  direct: DirectBook;
  sources: {
    tool:
      | Exclude<Tool, "git" | "shell">
      | "pnpm"
      | "bun"
      | "uv"
      | "pdm"
      | "poetry"
      | "go"
      | "mvn"
      | "gradle"
      | "nuget"
      | "dotnet"
      | "mamba"
      | "micromamba";
    purpose: string;
    endpoint: string | null;
    layer: string;
    note: string;
    route?: string;
    review: boolean;
    bypass: boolean;
    switchable: boolean;
    lab_registry?: string;
  }[];
  rev: number;
  recovery?: import("./recovery").Point | null;
  history: string[];
  installed: string[];
  info: {
    port: number | null;
    online: boolean;
  };
  env: string[];
  git_version: string;
  git_context: string;
};
export type WriteScope = {
  kind:
    | "git_https"
    | "npm_proxy"
    | "npm_bypass"
    | "npm_registry"
    | "pip"
    | "conda"
    | "uv"
    | "cargo"
    | "yarn"
    | "legacy_removal"
    | "local_list";
  detected: string[];
  overrides: string[];
};
export type Preview = {
  scope: WriteScope;
  token: number;
  from: string | null;
  to: string | null;
  label: string;
  file: string;
};
export type Sample = {
  npm?: "10.9.8" | "10.9.9";
  ms: number;
  bytes: number;
  commit: string;
  start?: string;
  setup_ms?: number;
  verified: boolean;
  port: number | null;
};
export const api = {
  importDirect: (rev: number) => invoke<boolean>("import_direct", { rev }),
  discardDirect: (rev: number) => invoke<void>("discard_direct", { rev }),
  previewDirect: (data: Snapshot, target: string, line: string | null) => {
    const request = directRequest(data.direct, data.rev, target, line);
    return request
      ? invoke<Preview>("preview", { request })
      : Promise.reject("原配置受保护或规则重叠");
  },
  chooseProject: () => invoke<ProjectReport | null>("choose_project"),
  scan: () => invoke<Snapshot>("scan"),
  preview: (
    tool: Tool | "uv",
    key: string,
    value: string | null,
    rev: number,
  ) =>
    publicRouteRequest(tool, key, value)
      ? invoke<Preview>("preview", { request: { tool, key, value, rev } })
      : Promise.reject("原配置受保护或规则重叠"),
  verify: (rev: number) => invoke<string[]>("verify", { rev }),
  apply: (rev: number, { token, scope }: Preview) =>
    invoke<boolean>("apply", { rev, token, scope }),
  recovery: (
    rev: number,
    action: import("./recovery").RecoveryAction,
    scope?: WriteScope,
  ) => invoke<void>("recovery", { rev, action, scope }),
  undo: (rev: number) => invoke<boolean>("undo", { rev }),
  cancel: () => invoke("cancel"),
  exportReport: (
    report: NonNullable<ReturnType<typeof import("./labReport").reportData>>,
  ) => invoke<number | null>("export_report", { report }),
  ticket: (plan: [string, number | null][], approved: boolean) =>
    invoke<number>("lab_ticket", { plan, approved }),
  run: (id: string, port: number | null, ticket: number) =>
    invoke<Sample>("benchmark", { id, port, ticket }),
  quickProbe: (ids: string[], port: number | null) =>
    invoke<ProbeRow[]>("quick_probe", { ids, port }),
};
export function validPort(port: string) {
  return /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536;
}
