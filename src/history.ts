export const ENVIRONMENTS = Object.freeze([
  "未标记",
  "家庭",
  "办公",
  "移动",
] as const);
// Positions are persistent codes. Never reorder or reuse a retired code.
const LEGACY = [
  ["github", "GitHub"],
  ["gitlab", "GitLab"],
  ["pip", "pip · PyPI"],
  ["conda", "Conda · 索引"],
  ["claude", "Claude Code · 冷安装 · 官方源"],
  ["claude-mirror", "Claude Code · 冷安装 · 镜像"],
  ["claude-upgrade", "Claude Code · 模拟升级 · 官方源"],
  ["claude-upgrade-mirror", "Claude Code · 模拟升级 · 镜像"],
  ["codex", "Codex · 官方源"],
  ["codex-mirror", "Codex · 镜像"],
  ["gemini", "Gemini CLI · 官方源"],
  ["gemini-mirror", "Gemini CLI · 镜像"],
] as const;
// Codes 4–11 are permanently reserved for the original npm runner. Append only.
const npmPresets = LEGACY.slice(4, 12);
const PRESETS = [
  ...LEGACY,
  ...npmPresets.map(([id, label]) => [`${id}:10.9.9`, label]),
  ...npmPresets.map(([id, label]) => [`${id}:unknown`, label]),
  ["pnpm-meta", "pnpm · curl · npm"],
  ["uv-meta", "uv · curl · PyPI"],
  ["cargo-index", "Cargo · curl · serde"],
];
const PATHS = ["直连参数", "本地代理参数"] as const;
export const HOUR = 3_600_000;
export const TTL = 7 * 24;
export const LIMIT = 100;
export const MAX_HOUR = Math.floor(8.64e15 / HOUR);

export type HistoryInput = Readonly<{
  id: string;
  path: "direct" | "proxy";
  rounds: number;
  stats: { attempts: number; success: number; ms: number | null };
}>;
type Aggregate = readonly [
  preset: number,
  path: number,
  success: number,
  seconds: number | null,
];
export type HistoryRow = readonly [
  hour: number,
  environment: number,
  ...Aggregate,
];
export type StoredHistory = {
  schema: 1;
  generation: string;
  enabled: boolean;
  environment: number;
  hour: number;
  records: HistoryRow[];
};

function integer(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}
export const validEnvironment = (n: unknown): n is number =>
  integer(n, 0, ENVIRONMENTS.length - 1);
export const validGeneration = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
    s,
  );

// Construct fresh primitives before crossing the async lock boundary. Never serialize inputs.
export function projectBatch(
  inputs: readonly HistoryInput[],
): Aggregate[] | null {
  if (
    !Array.isArray(inputs) ||
    !inputs.length ||
    inputs.length > PRESETS.length * PATHS.length
  )
    return null;
  const batch: Aggregate[] = [];
  for (const { id, path, rounds, stats } of inputs) {
    const code = PRESETS.findIndex(([key]) => key === id);
    const mode = path === "direct" ? 0 : path === "proxy" ? 1 : -1;
    if (
      code < 0 ||
      mode < 0 ||
      rounds !== 3 ||
      stats.attempts !== 3 ||
      batch.some(([c, p]) => c === code && p === mode)
    )
      return null;
    const { success, ms } = stats;
    if ((code >= 20 && code < 28 && success !== 0) || !integer(success, 0, 3)) return null;
    if (success === 3) {
      if (!integer(ms, 1, 120_000)) return null;
      batch.push([code, mode, success, Math.ceil(ms / 1000)]);
    } else {
      batch.push([code, mode, success, null]);
    }
  }
  return batch;
}

function validRow(row: unknown, hour: number): row is HistoryRow {
  if (!Array.isArray(row) || row.length !== 6) return false;
  const [time, env, preset, path, success, seconds] = row;
  return (
    integer(time, 0, hour) &&
    validEnvironment(env) &&
    integer(preset, 0, PRESETS.length - 1) &&
    integer(path, 0, 1) &&
    (preset < 20 || preset >= 28 || success === 0) &&
    integer(success, 0, 3) &&
    (success === 3 ? integer(seconds, 1, 120) : seconds === null)
  );
}

// Only accept the compact representation written by this schema, including unique keys.
export function decode(raw: string): StoredHistory | null {
  if (raw.length > 16384) return null;
  try {
    const value = JSON.parse(raw);
    if (
      value?.schema !== 1 ||
      !validGeneration(value.generation) ||
      typeof value.enabled !== "boolean" ||
      !validEnvironment(value.environment) ||
      !integer(value.hour, 0, MAX_HOUR) ||
      !Array.isArray(value.records) ||
      value.records.length > LIMIT
    )
      return null;
    const { schema, generation, enabled, environment, hour, records } = value;
    let previous = hour;
    for (const row of records) {
      if (!validRow(row, previous)) return null;
      previous = row[0];
    }
    const data = { schema, generation, enabled, environment, hour, records };
    return JSON.stringify(data) === raw ? data : null;
  } catch {
    return null;
  }
}

export function groupHistory(records: readonly HistoryRow[]) {
  const groups = new Map<
    string,
    { label: string; records: HistoryRow[]; scale: number }
  >();
  for (const row of records) {
    const [, env, preset, path, , seconds] = row;
    const key = `${env}:${preset}:${path}`;
    let group = groups.get(key);
    if (!group) {
      const version = preset >= 4 && preset <= 11 ? "限 npm 10.9.8" : preset >= 12 && preset <= 19 ? "限 npm 10.9.9" : "工具版本未知";
      group = {
        label: `${ENVIRONMENTS[env]} · ${PRESETS[preset][1]} · ${version} · ${PATHS[path]}`,
        records: [],
        scale: 1,
      };
      groups.set(key, group);
    }
    group.records.push(row);
    group.scale = Math.max(group.scale, seconds ?? 0);
  }
  // Preserve insertion order, not performance order. Null has no bar, not a zero-length bar.
  return Array.from(groups.values(), ({ label, records, scale }) => ({
    label,
    scale,
    points: records.map(([hour, , , , success, seconds]) => ({
      iso: new Date(hour * HOUR).toISOString(),
      count: `${success}/3 成功`,
      duration: seconds === null ? "不计时" : `≤ ${seconds} 秒`,
      percent: seconds === null ? null : (seconds / scale) * 100,
    })),
  }));
}
