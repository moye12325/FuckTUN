import {
  HOUR,
  TTL,
  LIMIT,
  MAX_HOUR,
  decode,
  projectBatch,
  validEnvironment,
  validGeneration,
  type HistoryInput,
  type HistoryRow,
  type StoredHistory,
} from "./history.ts";

export const HISTORY_KEY = "ft:bench-history:1";
type Platform = {
  storage: () => Pick<Storage, "getItem" | "setItem">;
  exclusive: <T>(task: () => T) => Promise<T>;
  now: () => number;
  generation: () => string;
  watch?: (refresh: () => Promise<void>) => () => void;
};
type Snapshot = Readonly<{
  status: "loading" | "ready" | "corrupt" | "unavailable" | "clock" | "paused";
  enabled: boolean;
  environment: number;
  records: readonly HistoryRow[];
}>;
const EMPTY: Snapshot = Object.freeze({
  status: "loading",
  enabled: false,
  environment: 0,
  records: Object.freeze([]),
});
declare const brand: unique symbol;
export type HistoryTicket = { readonly [brand]: true };

export function createHistoryStore(platform: Platform) {
  let snapshot = EMPTY;
  let visibleGeneration = "";
  // Revoke local authority immediately, even if the storage write fails.
  let epoch = 0;
  let suspended = false;
  let high = 0;
  let detached = false;
  const tickets = new WeakMap<
    HistoryTicket,
    { generation: string; started: number; epoch: number }
  >();
  const listeners = new Set<() => void>();
  let unwatch: (() => void) | undefined;

  function publish(status: Snapshot["status"], data?: StoredHistory) {
    if (detached) return;
    visibleGeneration = data?.generation ?? "";
    if (data && !data.enabled) suspended = false;
    snapshot = Object.freeze({
      status: suspended && data?.enabled ? "paused" : status,
      enabled: data?.enabled ?? false,
      environment: data?.environment ?? 0,
      records: data
        ? Object.freeze(data.records.map((row) => Object.freeze(row)))
        : EMPTY.records,
    });
    for (const listener of listeners) listener();
  }

  function rotate(data: StoredHistory) {
    const generation = platform.generation();
    if (!validGeneration(generation) || generation === data.generation)
      throw Error();
    data.generation = generation;
  }

  // Synchronous inside the origin-wide lock. Never write a snapshot or event payload back.
  async function transaction(
    change?: (data: StoredHistory, now: number, clockOK: boolean) => boolean,
    recoverCorrupt = false,
  ): Promise<boolean> {
    try {
      return await platform.exclusive(() => {
        try {
          const now = platform.now();
          if (!Number.isSafeInteger(now) || now < 0 || now > MAX_HOUR * HOUR)
            throw Error();
          const hour = Math.floor(now / HOUR);
          high = Math.max(hour, high);
          const storage = platform.storage();
          const raw = storage.getItem(HISTORY_KEY);
          const parsed = raw === null ? null : decode(raw);
          if (raw !== null && !parsed && !recoverCorrupt) {
            publish("corrupt");
            return false;
          }
          const data: StoredHistory = parsed ?? {
            schema: 1,
            generation: "",
            enabled: false,
            environment: 0,
            hour: high,
            records: [],
          };
          high = Math.max(high, data.hour);
          const maintain =
            data.hour !== high && (data.records.length > 0 || data.enabled);
          data.hour = high;
          const before = data.records.length;
          data.records = data.records.filter(([time]) => high - time < TTL);
          const clockOK = hour === high;
          const changed =
            recoverCorrupt && parsed
              ? false
              : (change?.(data, now, clockOK) ?? false);
          if (changed || maintain || data.records.length !== before) {
            storage.setItem(HISTORY_KEY, JSON.stringify(data));
          }
          publish(clockOK ? "ready" : "clock", data);
          return changed;
        } catch {
          publish("unavailable");
          return false;
        }
      });
    } catch {
      publish("unavailable");
      return false;
    }
  }

  async function refresh() {
    await transaction();
  }
  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      detached = false;
      unwatch = platform.watch?.(refresh);
      void refresh();
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        unwatch?.();
        unwatch = undefined;
        // Do not show an old snapshot between remount and the first locked refresh.
        detached = true;
        snapshot = EMPTY;
        visibleGeneration = "";
      }
    };
  }
  function setEnabled(enabled: boolean) {
    if (!enabled) {
      epoch++;
      suspended = true;
    }
    const seen = visibleGeneration;
    return transaction((data, _, clockOK) => {
      if (
        typeof enabled !== "boolean" ||
        data.enabled === enabled ||
        data.generation !== seen ||
        (enabled && !clockOK)
      )
        return false;
      rotate(data);
      data.enabled = enabled;
      return true;
    });
  }
  function setEnvironment(environment: number) {
    epoch++;
    const seen = visibleGeneration;
    return transaction((data, _, clockOK) => {
      if (
        !clockOK ||
        !data.enabled ||
        suspended ||
        seen !== data.generation ||
        !validEnvironment(environment) ||
        environment === data.environment
      )
        return false;
      rotate(data);
      data.environment = environment;
      return true;
    });
  }
  function clear() {
    epoch++;
    const seen = visibleGeneration;
    return transaction((data) => {
      if ((suspended && data.enabled) || data.generation !== seen) return false;
      rotate(data);
      data.environment = 0;
      data.records = [];
      return true;
    }, snapshot.status === "corrupt");
  }
  async function beginRun(): Promise<HistoryTicket | null> {
    if (snapshot.status !== "ready" || !snapshot.enabled) return null;
    const seen = visibleGeneration;
    const local = epoch;
    let ticket: HistoryTicket | null = null;
    await transaction((data, now, clockOK) => {
      if (clockOK && data.enabled && data.generation === seen && !suspended && local === epoch) {
        ticket = Object.freeze({}) as HistoryTicket;
        tickets.set(ticket, { generation: seen, started: now, epoch: local });
      }
      return false;
    });
    return snapshot.status === "ready" && local === epoch && !suspended ? ticket : null;
  }
  async function finishRun(
    ticket: HistoryTicket | null,
    inputs: readonly HistoryInput[],
  ) {
    if (!ticket) return false;
    const valid = tickets.get(ticket);
    if (!valid) return false;
    tickets.delete(ticket);
    let batch;
    try {
      batch = projectBatch(inputs);
    } catch {
      return false;
    }
    if (!batch) return false;
    const rows = batch;
    return transaction((data, now, clockOK) => {
      if (
        !clockOK ||
        !data.enabled ||
        suspended ||
        valid.epoch !== epoch ||
        valid.generation !== data.generation ||
        now < valid.started ||
        now - valid.started >= HOUR
      )
        return false;
      const fresh = rows.map((row): HistoryRow => [
        data.hour,
        data.environment,
        ...row,
      ]);
      data.records = [...fresh, ...data.records].slice(0, LIMIT);
      return true;
    });
  }
  return {
    getSnapshot: () => snapshot,
    subscribe,
    refresh,
    setEnabled,
    setEnvironment,
    clear,
    beginRun,
    finishRun,
  };
}
export type HistoryStore = ReturnType<typeof createHistoryStore>;

export function createBrowserHistoryStore(host: Window = window): HistoryStore {
  return createHistoryStore({
    storage: () => host.localStorage,
    now: Date.now,
    generation: () => host.crypto.randomUUID(),
    exclusive: (task) => {
      if (typeof host.crypto?.randomUUID !== "function") throw Error();
      return host.navigator.locks.request(
        HISTORY_KEY,
        { mode: "exclusive" },
        task,
      );
    },
    watch(refresh) {
      const hint = (event: StorageEvent) => {
        if (event.key === null || event.key === HISTORY_KEY) void refresh();
      };
      host.addEventListener("storage", hint);
      host.addEventListener("focus", refresh);
      host.addEventListener("pageshow", refresh);
      host.document.addEventListener("visibilitychange", refresh);
      // Rows expire simultaneously on UTC hour boundaries, not an hour after mount.
      function schedule(): number {
        return host.setTimeout(
          () => {
            timer = schedule();
            void refresh();
          },
          HOUR - (Date.now() % HOUR),
        );
      }
      let timer = schedule();
      return () => {
        host.removeEventListener("storage", hint);
        host.removeEventListener("focus", refresh);
        host.removeEventListener("pageshow", refresh);
        host.document.removeEventListener("visibilitychange", refresh);
        host.clearTimeout(timer);
      };
    },
  });
}
