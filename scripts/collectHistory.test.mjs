import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { createHistoryStore } from "../src/historyStore.ts";
import { collectHistory } from "../src/collectHistory.ts";

const cases = (...ids) =>
  ids.map((id) => ({ id, key: "private:7897", name: "private" }));
const ticket = Object.freeze({});
function fake(overrides = {}) {
  return {
    calls: [],
    begins: 0,
    getSnapshot: () => ({ enabled: true, status: "ready" }),
    beginRun() {
      this.begins++;
      return Promise.resolve(ticket);
    },
    async finishRun(grant, rows) {
      this.calls.push({ grant, rows });
      return true;
    },
    ...overrides,
  };
}
function rows(...ids) {
  return [3001, 1001, 2001].flatMap((ms, i) => {
    const order = i === 1 ? [...ids].reverse() : ids;
    return order.flatMap((id) =>
      (i === 1 ? ["proxy", "direct"] : ["direct", "proxy"]).map((mode) => [
        id,
        mode,
        {
          ms,
          port: mode === "direct" ? null : 7897,
          commit: "private",
          npm: /^(claude|codex|gemini)/.test(id) ? "10.9.8" : undefined,
          start: id.includes("upgrade") ? "private" : undefined,
          bytes: 303,
          verified: false,
        },
      ]),
    );
  });
}
function feed(capture, events) {
  for (const event of events) capture.push(...event);
}
async function opened(store, ...ids) {
  const capture = collectHistory(store, cases(...ids), 3);
  assert.equal(typeof capture?.push, "function");
  await tick(); // Simulate awaiting the first measurement, not a collector API.
  return capture;
}

test("disabled, stale, single-round or impossible plans never request a ticket", () => {
  const store = fake();
  for (const ids of [
    [],
    ["other"],
    ["github", "github"],
    ["pip", "conda"],
    ["codex", "gemini-mirror"],
    ["claude", "claude-upgrade-mirror"],
    ["github", "gitlab", "pip"],
  ]) {
    assert.equal(collectHistory(store, cases(...ids), 3), null);
  }
  for (const n of [1, 2, 4, "3"])
    assert.equal(collectHistory(store, cases("pip"), n), null);
  for (const state of [
    { enabled: false, status: "ready" },
    { enabled: true, status: "clock" },
  ]) {
    store.getSnapshot = () => state;
    assert.equal(collectHistory(store, cases("pip"), 3), null);
  }
  assert.equal(store.begins, 0);
});

test("Bench order, all presets, no case metadata or sample references, one submission", async () => {
  for (const ids of [
    ["github", "gitlab"],
    ["pip"],
    ["conda"],
    ...["claude", "claude-upgrade", "gemini", "codex"].flatMap((id) => [
      [id, `${id}-mirror`],
      [`${id}-mirror`],
    ]),
  ]) {
    const store = fake();
    const plan = cases(...ids);
    const capture = collectHistory(store, plan, 3);
    assert.equal(store.begins, 1);
    plan[0].id = "private";
    await tick();
    for (const [id, mode, sample] of rows(...ids)) {
      capture.push(id, mode, sample);
      sample.ms = 7000;
    }
    const first = capture.finish();
    capture.push("other", "proxy", "private");
    assert.equal(await capture.finish(), false);
    assert.equal(await first, true);
    assert.deepEqual(store.calls, [
      {
        grant: ticket,
        rows: ids.flatMap((id) =>
          ["direct", "proxy"].map((path) => ({
            id,
            path,
            rounds: 3,
            stats: { attempts: 3, success: 3, ms: 2001 },
          })),
        ),
      },
    ]);
  }
});

test("complete attempts include failures, but no partial median or failure text", async () => {
  const store = fake();
  const capture = await opened(store, "github");
  const events = rows("github");
  for (const e of events)
    if (e[1] === "proxy" || e[2].ms === 3001) e[2] = "private error";
  feed(capture, events);
  assert.equal(await capture.finish(), true);
  assert.deepEqual(
    store.calls[0].rows.map((r) => r.stats),
    [
      { attempts: 3, success: 2, ms: null },
      { attempts: 3, success: 0, ms: null },
    ],
  );
});

test("reject missing, extra, repeated within round, wrong mode/task or impossible value as a whole", async () => {
  const ids = ["github", "gitlab"];
  for (const mutate of [
    (a) => a.pop(),
    (a) => a.push(a[0]),
    (a) => a.splice(3, 1),
    (a) => {
      [a[1], a[4]] = [a[4], a[1]];
    }, // totals unchanged, duplicate in round 1
    (a) => (a[0][0] = "pip"),
    (a) => (a[0][1] = "other"),
    (a) => (a[0][2].port = 42),
    (a) => (a[1][2].port = null),
    ...[0, NaN, -1, 120001, 1.1].map((n) => (a) => (a[0][2].ms = n)),
  ]) {
    const store = fake();
    const capture = await opened(store, ...ids);
    const events = rows(...ids);
    mutate(events);
    feed(capture, events);
    assert.equal(await capture.finish(), false);
    assert.equal(store.calls.length, 0);
  }
});

test(
  "begin never blocks, no late authorization or replay after first attempt",
  { timeout: 1500 },
  async () => {
    for (const earlyFinish of [true, false]) {
      const { promise, resolve } = Promise.withResolvers();
      const store = fake({ beginRun: () => promise });
      const capture = collectHistory(store, cases("conda"), 3);
      const events = rows("conda");
      capture.push(...events[0]);
      if (!earlyFinish) {
        resolve(ticket);
        await tick();
      }
      feed(capture, events.slice(1));
      assert.equal(await capture.finish(), false);
      resolve(ticket);
      await tick();
      assert.equal(await capture.finish(), false);
      assert.equal(store.calls.length, 0);
    }
  },
);

test("ticket denial, lock rejection and exceptions are contained", async () => {
  for (const bad of [
    async () => null,
    async () => {
      throw Error("private");
    },
    () => {
      throw Error("private");
    },
  ]) {
    const store = fake({ beginRun: bad });
    const capture = collectHistory(store, cases("pip"), 3);
    await tick();
    if (capture) {
      feed(capture, rows("pip"));
      assert.equal(await capture.finish(), false);
    }
    assert.equal(store.calls.length, 0);
  }
  for (const finishRun of [
    async () => false,
    async () => {
      throw Error();
    },
    () => {
      throw Error();
    },
  ]) {
    const capture = await opened(fake({ finishRun }), "pip");
    feed(capture, rows("pip"));
    assert.equal(await capture.finish(), false);
  }
});

test(
  "a pending store commit cannot block finish or be submitted twice",
  { timeout: 2000 },
  async () => {
    let calls = 0;
    const capture = await opened(
      fake({
        finishRun() {
          calls++;
          return new Promise(() => {});
        },
      }),
      "pip",
    );
    feed(capture, rows("pip"));
    assert.equal(await capture.finish(), undefined); // no cancellation API; outcome unknown
    assert.equal(await capture.finish(), false);
    assert.equal(calls, 1);
  },
);

test("ready store: cross-window clear revokes old batch; only new aggregates persist", async () => {
  let raw = null,
    serial = 0;
  const platform = {
    storage: () => ({
      getItem: () => raw,
      setItem: (_, v) => {
        raw = v;
      },
    }),
    generation: () =>
      `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`,
    now: () => 3600000,
    exclusive: async (task) => task(),
  };
  const a = createHistoryStore(platform),
    b = createHistoryStore(platform);
  await a.refresh();
  assert.equal(await a.setEnabled(true), true);
  const old = await opened(a, "pip");
  feed(old, rows("pip"));
  await b.refresh();
  assert.equal(await b.clear(), true);
  assert.equal(await old.finish(), false);
  assert.deepEqual(JSON.parse(raw).records, []);
  const fresh = await opened(a, "pip");
  feed(fresh, rows("pip"));
  assert.equal(await fresh.finish(), true);
  assert.deepEqual(JSON.parse(raw).records, [
    [1, 0, 2, 0, 3, 3],
    [1, 0, 2, 1, 3, 3],
  ]);
});

test("do not persist a mixed artifact, unverified shallow boundary or changed upgrade baseline", async () => {
  for (const [id, field, value] of [
    ["github", "commit", ""],
    ["pip", "commit", "other"],
    ["claude-upgrade", "start", "changed"],
    ["claude-upgrade-mirror", "start", undefined],
  ]) {
    const store = fake();
    const c = await opened(store, id);
    const events = rows(id);
    events[3][2][field] = value;
    feed(c, events);
    assert.equal(await c.finish(), false);
    assert.equal(store.calls.length, 0);
  }
});

test("npm runner changes close history; unknown failures and new pair have separate codes", async () => {
  for (const mode of ["change", "failure", "new"]) {
    const store = fake(), capture = await opened(store, "codex");
    const events = rows("codex");
    for (const e of events) if (mode === "failure") e[2] = "error"; else e[2].npm = "10.9.9";
    if (mode === "change") events[2][2].npm = "10.9.8";
    feed(capture, events);
    assert.equal(await capture.finish(), mode !== "change");
    if (mode !== "change") assert.equal(store.calls[0].rows[0].id, mode === "failure" ? "codex:unknown" : "codex:10.9.9");
  }
});
