import type { Sample } from "./api";
export type Attempt = Sample | string;
export function stats(attempts: Attempt[]) {
  const valid = attempts
    .filter((s): s is Sample => typeof s !== "string")
    .sort((a, b) => a.ms - b.ms);
  const n = valid.length;
  const ms = n
    ? (valid[Math.floor((n - 1) / 2)].ms + valid[Math.floor(n / 2)].ms) / 2
    : null;
  return {
    ms,
    success: n,
    ids: valid.map((s) => s.commit),
    verified: valid.every((s) => s.verified),
  };
}
export function compare(
  d: ReturnType<typeof stats>,
  p: ReturnType<typeof stats>,
  rounds: number,
) {
  if (d.success !== rounds || p.success !== rounds || !d.ms || !p.ms)
    return "样本不完整";
  const ids = new Set([...d.ids, ...p.ids]);
  if (ids.has("") || ids.size !== 1) return "产物不同，暂不比较";
  const delta = Math.min(
    99,
    Math.round((1 - Math.min(p.ms, d.ms) / Math.max(p.ms, d.ms)) * 100),
  );
  if (!delta) return "耗时接近";
  return `${p.ms < d.ms ? "代理" : "直连"}耗时少 ${delta}%`;
}

// Fixed display order: official direct/proxy, mirror direct/proxy.
export function matrix(series: ReturnType<typeof stats>[], rounds: number) {
  if (series.length !== 4 || series.some((s) => s.success !== rounds || !s.ms))
    return "样本不完整，不排名";
  const ids = new Set(series.flatMap((s) => s.ids));
  if (ids.has("") || ids.size !== 1) return "产物不同，暂不比较";
  if (rounds !== 3) return "单轮耗时仅供参考，不排名";
  const values = series.map((s) => s.ms!);
  const min = Math.min(...values);
  if (values.filter((v) => v === min).length > 1) return "最低中位数并列";
  const label = [
    "官方源 · 直连",
    "官方源 · 本地代理",
    "镜像 · 直连",
    "镜像 · 本地代理",
  ][values.indexOf(min)];
  return `本次中位数最低：${label} · ${(min / 1000).toFixed(2)} s`;
}
