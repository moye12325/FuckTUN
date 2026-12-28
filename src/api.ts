import type { ProjectReport } from "./project.ts";
import { invoke } from "@tauri-apps/api/core";
import type { EvidenceRow } from "./evidence.ts";
export type Row = { key: string; value: string; editable: boolean };
export type Source = { rows: Row[]; error: string };
export type Tool = "git" | "npm" | "pip" | "conda" | "cargo" | "yarn" | "clash";
export type Snapshot = Record<Tool, Source> & {
  evidence: EvidenceRow[];
  sources: {
    tool:
      | Exclude<Tool, "git" | "clash">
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
  history: string[];
  installed: string[];
  info: {
    port: number | null;
    online: boolean;
    count: number;
    mode: string;
    groups: string[];
  };
  env: string[];
  git_version: string;
  git_context: string;
};
export type Preview = {
  token: number;
  from: string | null;
  to: string | null;
  label: string;
  file: string;
};
export type Sample = {
  ms: number;
  bytes: number;
  commit: string;
  start?: string;
  setup_ms?: number;
  verified: boolean;
  port: number | null;
};
export const api = {
  chooseProject: () => invoke<ProjectReport | null>("choose_project"),
  terminal: (port: number, bypass: string) =>
    invoke("terminal", { port, bypass }),
  scan: () => invoke<Snapshot>("scan"),
  hit: (host: string) => invoke<string | null>("hit", { host }),
  preview: (tool: Tool, key: string, value: string | null, rev: number) =>
    invoke<Preview>("preview", { request: { tool, key, value, rev } }),
  verify: (rev: number) => invoke<string[]>("verify", { rev }),
  apply: (rev: number, token: number) =>
    invoke<boolean>("apply", { rev, token }),
  undo: (rev: number) => invoke<boolean>("undo", { rev }),
  cancel: () => invoke("cancel"),
  ticket: () => invoke<number>("lab_ticket"),
  run: (id: string, port: number | null, ticket: number) =>
    invoke<Sample>("benchmark", { id, port, ticket }),
};
export function validPort(port: string) {
  return /^\d+$/.test(port) && Number(port) > 0 && Number(port) < 65536;
}
