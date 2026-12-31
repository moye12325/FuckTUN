// No transport objects or free-form labels cross the report IPC.
const ids = new Set([
  "github",
  "github-refs",
  "gitlab",
  "gitlab-refs",
  "pip",
  "conda",
  "pnpm-meta",
  "uv-meta",
  "cargo-index",
  ...["claude", "claude-upgrade", "codex", "gemini"].flatMap((id) => [
    id,
    `${id}-mirror`,
  ]),
]);
type Counts = { attempts: number; success: number; ms: number | null };
export function reportData(
  tasks: string[],
  series: Counts[],
  rounds: number,
  english: boolean,
) {
  if (
    ![1, 3].includes(rounds) ||
    tasks.length < 1 ||
    tasks.length > 2 ||
    series.length !== tasks.length * 2 ||
    tasks.some((id) => !ids.has(id))
  )
    return null;
  for (const { attempts, success, ms } of series) {
    if (
      attempts !== rounds ||
      !Number.isInteger(success) ||
      success < 0 ||
      success > rounds ||
      (success === rounds &&
        (!ms || !Number.isSafeInteger(ms) || ms < 1 || ms > 120000))
    )
      return null;
  }
  return {
    english,
    rounds,
    tasks: tasks.map((id, i) => ({
      id,
      groups: series
        .slice(i * 2, i * 2 + 2)
        .map(({ success, ms }) => ({
          success,
          ms: success === rounds ? ms : null,
        })),
    })),
  };
}
