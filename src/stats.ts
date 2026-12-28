import type { Sample } from "./api";
export type Attempt = Sample | string;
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
        ? s.start
        : "";
    }),
    ids: valid.map((s) => s.commit),
    verified: n > 0 && n === attempts.length && valid.every((s) => s.verified === true),
  };
}
function comparable(series: ReturnType<typeof stats>[], rounds: number) {
  if (
    series.some((s) => s.attempts !== rounds || s.success !== rounds || !s.ms)
  )
    return "样本不完整";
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
) {
  const reason = comparable([d, p], rounds);
  if (reason || !d.ms || !p.ms) return reason ?? "样本不完整";
  const delta = Math.min(
    99,
    Math.round((1 - Math.min(p.ms, d.ms) / Math.max(p.ms, d.ms)) * 100),
  );
  if (!delta) return "耗时接近";
  return `${p.ms < d.ms ? "代理参数组" : "直连参数组"}耗时少 ${delta}%`;
}

// Fixed display order: official direct/proxy, mirror direct/proxy.
export function matrix(series: ReturnType<typeof stats>[], rounds: number) {
  if (series.length !== 4) return "样本不完整，不排名";
  const reason = comparable(series, rounds);
  if (reason) return reason;
  const values = series.map((s) => s.ms!);
  const min = Math.min(...values);
  if (values.filter((v) => v === min).length > 1) return "最低中位数并列";
  const label = [
    "官方源 · 直连参数组",
    "官方源 · 本地代理参数组",
    "镜像 · 直连参数组",
    "镜像 · 本地代理参数组",
  ][values.indexOf(min)];
  return `本次中位数最低：${label} · ${(min / 1000).toFixed(2)} s`;
}
