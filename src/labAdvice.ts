import { comparable, type stats } from "./stats.ts";
type Group = ReturnType<typeof stats>;
type Mode = "direct" | "proxy";
type Context = {
  id: string;
  baseline: Mode | null;
  locked: boolean;
  complete: boolean;
  rounds: number;
  pair: [Group, Group];
  dual?: Group[];
};

// Only propose retrying this task's parameters. Never change registry or erase a bypass.
export function suggestion({
  id,
  baseline,
  locked,
  complete,
  rounds,
  pair,
  dual,
}: Context) {
  if (
    locked ||
    !complete ||
    !baseline ||
    rounds !== 3 ||
    comparable(pair, rounds)
  )
    return null;
  const npm = /^(claude(-upgrade)?|codex|gemini)(-mirror)?$/.test(id);
  if (!npm && id !== "github" && id !== "gitlab") return null;
  if (dual) {
    const offset = id.endsWith("-mirror") ? 2 : 0;
    if (
      !npm ||
      dual.length !== 4 ||
      pair.some((g, i) => dual[offset + i] !== g) ||
      comparable(dual, rounds)
    )
      return null;
  }
  if (
    npm &&
    (baseline === "direct" ||
      !pair[1].verified ||
      !pair[1].runners.every((v) => v === "10.9.8" || v === "10.9.9"))
  )
    return null;
  const [current, alternative] =
    baseline === "direct" ? pair : [pair[1], pair[0]];
  const before = current.ms,
    after = alternative.ms;
  if (!before || !after || before - after < 100 || after > before * 0.9)
    return null;
  const to: Mode = baseline === "proxy" ? "direct" : "proxy";
  return {
    from: baseline,
    to,
    before,
    after,
    delta: Math.min(99, Math.round(((before - after) * 100) / before)),
  };
}
