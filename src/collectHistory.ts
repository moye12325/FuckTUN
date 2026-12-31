import type { HistoryStore, HistoryTicket } from "./historyStore.ts";
import type { Attempt } from "./stats.ts";

type Store = Pick<HistoryStore, "getSnapshot" | "beginRun" | "finishRun">;
type Batch = Parameters<Store["finishRun"]>[1];
const paths = ["direct", "proxy"] as const;
const plans = [
  ["github", "gitlab"],
  ["pip"],
  ["conda"],
  ["pnpm-meta"],
  ["uv-meta"],
  ["cargo-index"],
  ["claude", "claude-mirror"],
  ["claude-upgrade", "claude-upgrade-mirror"],
  ["codex", "codex-mirror"],
  ["gemini", "gemini-mirror"],
];

// Only preset constants cross into the collector. Never capture a Bench case/key.
function presets(cases: readonly { id: string }[]) {
  const first = cases[0]?.id;
  if (cases.length === 1 && plans.some((pair) => pair.includes(first)))
    return [first];
  if (cases.length === 2)
    return plans.find(
      (pair) =>
        pair.length === 2 && pair[0] === first && pair[1] === cases[1]?.id,
    );
}

// A submitted store transaction cannot be cancelled. Timeout means unknown,
// not a failed write: never retry. The store checks generation inside the lock.
async function submit(store: Store, ticket: HistoryTicket, batch: Batch) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), 500);
    });
    return await Promise.race([store.finishRun(ticket, batch), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function collectHistory(
  store: Store,
  cases: readonly { id: string }[],
  rounds: number,
) {
  if (rounds !== 3) return null;
  const ids = presets(cases);
  if (!ids) return null;
  try {
    const state = store.getSnapshot();
    if (state.status !== "ready" || state.enabled !== true) return null;
    return capture(store, ids, store.beginRun());
  } catch {
    return null;
  }
}

function capture(
  store: Store,
  ids: string[],
  grant: Promise<HistoryTicket | null>,
) {
  const groups = ids.flatMap((id) =>
    paths.map((path) => ({ id, path, times: [] as number[] })),
  );
  // Only checkedSample successes reach this point. Compare evidence in memory
  // within each preset (both parameter groups); never hand it to the store.
  const identities = new Map<string, { commit: string; start?: string }>();
  const width = groups.length;
  let count = 0;
  const npm = /^(claude|codex|gemini)/.test(ids[0]);
  let runner: string | undefined;
  let ticket: HistoryTicket | null = null;
  let closed = false;
  function close() {
    closed = true;
    ticket = null;
    identities.clear();
    groups.length = 0;
  }
  // The first attempt is the deadline for authorization. Do not queue samples.
  void grant.then((value) => {
    if (!value) close();
    else if (!closed) ticket = value;
  }, close);

  return {
    push(id: string, mode: (typeof paths)[number], sample: Attempt) {
      if (closed) return;
      if (!ticket || count >= width * 3) return close();
      // Bench reverses both task and path order in the middle round.
      const slot = count % width;
      const group =
        groups[count >= width && count < width * 2 ? width - 1 - slot : slot];
      if (group.id !== id || group.path !== mode) return close();
      if (typeof sample !== "string") {
        if (npm) {
          if (sample.npm !== "10.9.8" && sample.npm !== "10.9.9") return close();
          if (runner && runner !== sample.npm) return close();
          runner = sample.npm;
        }
        const { ms, port } = sample;
        if (!Number.isSafeInteger(ms) || ms < 1 || ms > 120_000) return close();
        if (
          mode === "direct"
            ? port !== null
            : port === null ||
              !Number.isInteger(port) ||
              port < 1 ||
              port > 65535
        )
          return close();
        const { commit, start } = sample;
        const first = identities.get(id);
        if (!commit || (id.includes("-upgrade") ? !start : start !== undefined) ||
            (first && (first.commit !== commit || first.start !== start))) return close();
        if (!first) identities.set(id, { commit, start });
        group.times.push(ms);
      }
      count++;
    },
    async finish() {
      if (!ticket || count !== width * 3) {
        close();
        return false;
      }
      const permit = ticket;
      const batch = groups.map(({ id, path, times }) => ({
        id: !npm || runner === "10.9.8" ? id : `${id}:${runner ?? "unknown"}`,
        path,
        rounds: 3,
        stats: {
          attempts: 3,
          success: times.length,
          ms: times.length === 3 ? times.sort((a, b) => a - b)[1] : null,
        },
      }));
      close();
      return submit(store, permit, batch);
    },
  };
}
