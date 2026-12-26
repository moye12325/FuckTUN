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
