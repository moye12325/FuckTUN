import { textFor } from "./i18n.ts";
import type { Sample } from "./api";
export type Attempt = Sample | string;
// Identity is comparison evidence, not a label. Reject blank or malformed IPC values.
function identity(value: unknown) {
  return typeof value === "string" &&
    value.trim() !== "" &&
    !/[\r\n\0]/.test(value)
    ? value
    : "";
}
export function stats(attempts: Attempt[], upgrade = false) {
  const valid = attempts
    .filter(
      (s): s is Sample =>
        typeof s !== "string" && Number.isFinite(s.ms) && s.ms > 0,
    )
    .sort((a, b) => a.ms - b.ms);
  const n = valid.length;
  const ms = n
    ? (valid[Math.floor((n - 1) / 2)].ms + valid[Math.floor(n / 2)].ms) / 2
    : null;
  return {
    ms,
    success: n,
    attempts: attempts.length,
    starts: valid.map((s) => {
      if (!upgrade && s.start === undefined && s.setup_ms === undefined)
        return null;
      return upgrade &&
        s.start &&
        Number.isFinite(s.setup_ms) &&
        s.setup_ms! >= 0
        ? identity(s.start)
        : "";
    }),
    runners: valid.map((s) => s.npm ?? null),
    ids: valid.map((s) => identity(s.commit)),
    verified:
      n > 0 && n === attempts.length && valid.every((s) => s.verified === true),
  };
}
export function comparable(series: ReturnType<typeof stats>[], rounds: number) {
  if (
    series.some((s) => s.attempts !== rounds || s.success !== rounds || !s.ms)
  )
    return "样本不完整";
  if (new Set(series.flatMap((s) => s.runners)).size !== 1)
    return "工具版本不同，暂不比较";
  const starts = new Set(series.flatMap((s) => s.starts));
  if (starts.has("") || starts.size !== 1)
    return "升级起点不同或证据不足，暂不比较";
  const ids = new Set(series.flatMap((s) => s.ids));
  if (ids.has("") || ids.size !== 1) return "产物不同，暂不比较";
  if (rounds !== 3) return "单轮耗时仅供参考，不排名";
}
export function compare(
  d: ReturnType<typeof stats>,
  p: ReturnType<typeof stats>,
  rounds: number,
  t = textFor("zh-CN"),
) {
  const reason = comparable([d, p], rounds);
  if (reason || !d.ms || !p.ms) return t(reason ?? "样本不完整");
  const delta = Math.min(
    99,
    Math.round((1 - Math.min(p.ms, d.ms) / Math.max(p.ms, d.ms)) * 100),
  );
  if (!delta) return t("耗时接近");
  return t(
    p.ms < d.ms ? "代理参数组耗时少 {delta}%" : "直连参数组耗时少 {delta}%",
    { delta },
  );
}

// Fixed display order: official direct/proxy, mirror direct/proxy.
export function matrix(
  series: ReturnType<typeof stats>[],
  rounds: number,
  t = textFor("zh-CN"),
) {
  if (series.length !== 4) return t("样本不完整，不排名");
  const reason = comparable(series, rounds);
  if (reason) return t(reason);
  const values = series.map((s) => s.ms!);
  const min = Math.min(...values);
  if (values.filter((v) => v === min).length > 1) return t("最低中位数并列");
  const label = (
    [
      "官方源 · 直连参数组",
      "官方源 · 本地代理参数组",
      "镜像 · 直连参数组",
      "镜像 · 本地代理参数组",
    ] as const
  )[values.indexOf(min)];
  return t("本次中位数最低：{label} · {time} s", {
    label: t(label),
    time: (min / 1000).toFixed(2),
  });
}

// Check the transport response once, before display, aggregation or local history.
export function checkedSample(
  id: string,
  port: number | null,
  sample: Sample,
): Attempt {
  const usesNpm = /^(?:claude(?:-upgrade)?|codex|gemini)(?:-mirror)?$/.test(id);
  const resource = ["pnpm-meta", "uv-meta", "cargo-index"].includes(id);
  const invalid = "样本与预设或参数组不一致";
  if (
    !sample ||
    sample.port !== port ||
    (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) ||
    !Number.isSafeInteger(sample.ms) ||
    sample.ms <= 0 ||
    !Number.isSafeInteger(sample.bytes) ||
    sample.bytes < 0 ||
    typeof sample.verified !== "boolean" ||
    (sample.verified && ((!usesNpm && !resource && id !== "conda") || port === null)) ||
    typeof sample.commit !== "string"
  )
    return invalid;
  const { commit, start, setup_ms } = sample;
  if (usesNpm ? sample.npm !== "10.9.8" && sample.npm !== "10.9.9" : sample.npm !== undefined)
    return invalid;
  if (id === "claude-upgrade" || id === "claude-upgrade-mirror") {
    return typeof start === "string" &&
      /^2\.1\.357 · [0-9a-f]{64}$/.test(start) &&
      /^2\.1\.358 · [0-9a-f]{64}$/.test(commit) &&
      typeof setup_ms === "number" &&
      Number.isSafeInteger(setup_ms) &&
      setup_ms >= 0
      ? sample
      : invalid;
  }
  if (start !== undefined || setup_ms !== undefined) return invalid;
  if (resource)
    return sample.bytes > 0 && sample.bytes <= 4194304 && commit.startsWith(`${id}:`) &&
      /^[a-f0-9]{16}$/.test(commit.slice(id.length + 1)) ? sample : invalid;
  const oid =
    /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(commit) && !/^0+$/.test(commit);
  if (id === "github-refs" || id === "gitlab-refs")
    return sample.bytes === 0 && oid ? sample : invalid;
  if (id === "github" || id === "gitlab") {
    // A repository with no shallow boundary is still a timed clone; never rank it.
    return sample.bytes > 0 && (commit === "" || oid) ? sample : invalid;
  }
  if (id === "pip" || id === "conda")
    return sample.bytes > 0 && /^[a-f0-9]{16}$/.test(commit) ? sample : invalid;
  if (/^(?:claude|codex|gemini)(?:-mirror)?$/.test(id))
    return /^\d+\.\d+\.\d+ · [a-f0-9]{64}$/.test(commit) ? sample : invalid;
  return invalid;
}
