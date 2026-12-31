import test from "node:test";
import assert from "node:assert/strict";
import { stats } from "../src/stats.ts";
import { labCases } from "../src/lab.ts";
import { groupHistory } from "../src/history.ts";
import {
  createHistoryStore,
  createBrowserHistoryStore,
  HISTORY_KEY,
} from "../src/historyStore.ts";

const HOUR = 3600000,
  start = 500000 * HOUR;
const input = (id = "github", path = "direct", ms = 1527) => ({
  id,
  path,
  rounds: 3,
  stats: { attempts: 3, success: 3, ms },
});

// Two isolated clients, one origin. Every access must be inside the shared lock.
function origin() {
  let tail = Promise.resolve(),
    held = false,
    serial = 0;
  const db = {
    now: start,
    raw: null,
    writes: [],
    fault: "",
    read: () => JSON.parse(db.raw),
    client(watch) {
      return createHistoryStore({
        now: () => db.now,
        generation: () =>
          `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`,
        async exclusive(fn) {
          if (db.fault === "lock") throw Error("secret");
          const op = tail.then(() => {
            held = true;
            try {
              return fn();
            } finally {
              held = false;
            }
          });
          tail = op.catch(() => {});
          return op;
        },
        storage() {
          assert.ok(held);
          if (db.fault === "access") throw Error("secret");
          return {
            getItem(key) {
              assert.ok(held);
              assert.equal(key, HISTORY_KEY);
              if (db.fault === "get") throw Error("secret");
              return db.raw;
            },
            setItem(key, value) {
              assert.ok(held);
              assert.equal(key, HISTORY_KEY);
              if (db.fault === "set") throw Error("secret");
              db.writes.push(value);
              db.raw = value;
            },
          };
        },
        watch,
      });
    },
  };
  return db;
}
async function enabled(db) {
  const store = db.client();
  await store.refresh();
  await store.setEnabled(true);
  assert.equal(store.getSnapshot().enabled, true);
  return store;
}
async function add(store, rows = [input()]) {
  return store.finishRun(await store.beginRun(), rows);
}

test("默认关闭；不从过期的授权视图发票，不在完成时补授权", async () => {
  const db = origin(),
    a = db.client();
  assert.equal(a.getSnapshot().status, "loading");
  await a.refresh();
  assert.equal(a.getSnapshot().enabled, false);
  await a.setEnabled("true");
  await a.setEnvironment(1);
  const old = await a.beginRun();
  assert.equal(old, null);
  assert.equal(db.raw, null);
  await enabled(db);
  assert.equal(await a.beginRun(), null);
  assert.equal(await a.finishRun(old, [input()]), false);
  assert.deepEqual(db.read().records, []);
});

test("合成 stats：只写数字桶和成功数；单次值、名称、版本、错误、地址和额外字段永不落盘", async () => {
  const db = origin(),
    a = await enabled(db);
  await a.setEnvironment(2);
  const secret = "secret-游记-10.9.8-https://demo.invalid:7891";
  const sample = (ms) => ({
    ms,
    commit: secret,
    start: secret,
    setup_ms: 4350,
  });
  const rows = [0, 1, 2, 3].map((n, i) => ({
    ...input(["github", "gitlab", "pip", "conda"][i], "proxy"),
    name: secret,
    port: 7891,
    version: secret,
    toJSON() {
      throw Error(secret);
    },
    stats: stats(
      [sample(1345), sample(2467), sample(3778)]
        .slice(0, n)
        .concat(Array(3 - n).fill(secret)),
    ),
  }));
  assert.equal(await add(a, rows), true);
  assert.deepEqual(Object.keys(db.read()).sort(), [
    "enabled",
    "environment",
    "generation",
    "hour",
    "records",
    "schema",
  ]);
  assert.deepEqual(
    db.read().records,
    rows.map((_, i) => [500000, 2, i, 1, i, i === 3 ? 3 : null]),
  );
  for (const raw of db.writes)
    assert.doesNotMatch(
      raw,
      /secret|游记|https|7891|10\.9\.8|1345|2467|3778|4350|github|proxy|办公/,
    );
});

test("单轮、未完成、伪造枚举、非法统计、重复路径或超大批次均不入库", async () => {
  const db = origin(),
    a = await enabled(db);
  const row = input();
  for (const change of [
    { rounds: 1 },
    { id: "__proto__" },
    { id: "github:7890" },
    { path: "direct " },
    ...[
      { attempts: 2 },
      { success: 4 },
      { success: 1.5 },
      { ms: 0 },
      { ms: NaN },
      { ms: 120001 },
      { ms: 1.5 },
      { ms: null },
    ].map((s) => ({ stats: { ...row.stats, ...s } })),
  ]) {
    assert.equal(await add(a, [{ ...row, ...change }]), false);
  }
  for (const rows of [[], [row, row], Array(25).fill(row)])
    assert.equal(await add(a, rows), false);
  await a.setEnvironment("家庭");
  await a.setEnvironment(4);
  assert.equal(db.read().environment, 0);
  assert.deepEqual(db.read().records, []);
});

test("当前 labCases 的 12 个固定预设均分组，来源、升级、环境、路径互不合并；各组独立刻度", async () => {
  const db = origin(),
    a = await enabled(db);
  const ids = [
    ...[
      "github",
      "gitlab",
      "pip",
      "conda",
      "claude",
      "codex",
      "gemini",
    ].flatMap((id) => labCases(id, "dual", null, false, "7891", 3)),
    ...labCases("claude", "dual", null, true, "7891", 3),
  ].map((c) => c.id);
  assert.equal(ids.length, 12);
  for (const id of ids) await add(a, [input(id), input(id, "proxy")]);
  await add(a, [input("github", "direct", 120000)]);
  await a.setEnvironment(1);
  await add(a);
  const groups = groupHistory(a.getSnapshot().records);
  assert.equal(groups.length, 25);
  assert.equal(new Set(groups.map((g) => g.label)).size, 25);
  assert.equal(groups.find((g) => g.points.length === 2).scale, 120);
  assert.equal(groups.filter((g) => g.scale === 2).length, 24);
  assert.match(groups[0].label, /^家庭 · GitHub · 工具版本未知 · 直连参数$/);
});

test("坏数据不展示、不自动改写或授权；明确清空才恢复为关闭", async () => {
  const db = origin(),
    a = await enabled(db);
  await add(a);
  const good = db.read(),
    r = good.records[0];
  const bad = [
    "{",
    "null",
    "[]",
    " ".repeat(16384) + db.raw,
    ...[
      { extra: "secret" },
      { schema: 2 },
      { enabled: 1 },
      { environment: 4 },
      { generation: "secret" },
      { hour: -1 },
      { records: Array(101).fill(r) },
      ...[
        [...r, "secret"],
        [500001, ...r.slice(1)],
        [500000, 0, 31, 1, 3, 2],
        [500000, 0, 0, 2, 3, 2],
        [500000, 0, 0, 0, 1, 2],
        [500000, 0, 0, 0, 3, 0],
        [500000, "家庭", 0, 0, 3, 1],
      ].map((row) => ({ records: [row] })),
    ].map((v) => JSON.stringify({ ...good, ...v })),
  ];
  for (const raw of bad) {
    db.raw = raw;
    await a.refresh();
    assert.equal(a.getSnapshot().status, "corrupt");
    assert.deepEqual(a.getSnapshot().records, []);
    await a.setEnabled(true);
    assert.equal(await a.beginRun(), null);
    assert.equal(db.raw, raw);
  }
  await a.clear();
  assert.equal(db.read().enabled, false);
  assert.deepEqual(db.read().records, []);
});

test("锁、访问、读取、配额异常与坏时钟：不清空其他窗口的记录，不泄露原错", async () => {
  for (const fault of ["lock", "access", "get", "set", "clock"]) {
    const db = origin(),
      a = await enabled(db),
      b = await enabled(db);
    const ticket = await a.beginRun();
    await add(b);
    const good = db.raw;
    db.fault = fault;
    if (fault === "clock") db.now = NaN;
    assert.equal(await a.finishRun(ticket, [input()]), false);
    assert.equal(a.getSnapshot().status, "unavailable");
    assert.doesNotMatch(JSON.stringify(a.getSnapshot()), /secret/);
    await a.clear();
    assert.equal(db.raw, good);
    db.fault = "";
    db.now = start;
    await a.refresh();
    assert.equal(a.getSnapshot().records.length, 1);
    assert.equal(await a.finishRun(ticket, [input()]), false);
  }
});

test("交错追加不丢失；同小时新条优先；全局上限 100，快照不可篡改", async () => {
  const db = origin(),
    a = await enabled(db),
    b = await enabled(db);
  const ta = await a.beginRun(),
    tb = await b.beginRun();
  assert.deepEqual(
    await Promise.all([
      a.finishRun(ta, [input()]),
      b.finishRun(tb, [input("gitlab")]),
    ]),
    [true, true],
  );
  assert.deepEqual(
    db.read().records.map((r) => r[2]),
    [1, 0],
  );
  for (let i = 1; i <= 101; i++)
    await add(a, [input("pip", "proxy", 1000 * i)]);
  assert.deepEqual(
    db.read().records.map((r) => r[5]),
    Array.from({ length: 100 }, (_, i) => 101 - i),
  );
  const snap = a.getSnapshot();
  assert.equal(snap, a.getSnapshot());
  assert.throws(() => (snap.records[0][5] = 77));
  assert.throws(() => snap.records.pop());
});

test("清空、关开、切组再切回、删除再授权：旧窗口晚到的批次不能复活", async () => {
  for (const action of ["clear", "toggle", "environment", "external"]) {
    const db = origin(),
      a = await enabled(db),
      b = await enabled(db);
    await add(a);
    const t = await a.beginRun();
    if (action === "clear") await b.clear();
    if (action === "toggle") {
      await b.setEnabled(false);
      await b.setEnabled(true);
    }
    if (action === "environment") {
      await b.setEnvironment(1);
      await b.setEnvironment(0);
    }
    if (action === "external") {
      db.raw = null;
      await b.refresh();
      await b.setEnabled(true);
    }
    const before = db.raw;
    assert.equal(await a.finishRun(t, [input()]), false);
    assert.equal(db.raw, before);
    if (action === "clear" || action === "external")
      assert.deepEqual(db.read().records, []);
  }
});

test("写与清空两种锁顺序均以清空为界；新批次不受旧窗口覆盖", async () => {
  for (const clearFirst of [true, false]) {
    const db = origin(),
      a = await enabled(db),
      b = await enabled(db);
    const ticket = await a.beginRun(),
      write = () => a.finishRun(ticket, [input()]);
    await Promise.all(clearFirst ? [b.clear(), write()] : [write(), b.clear()]);
    assert.deepEqual(db.read().records, []);
    await add(b, [input("pip")]);
    await a.refresh();
    assert.deepEqual(
      a.getSnapshot().records.map((r) => r[2]),
      [2],
    );
  }
});

test("票据不可复制、跨窗口或重用；超过一小时及倒拨均拒写", async () => {
  const db = origin(),
    a = await enabled(db),
    b = await enabled(db);
  const t = await a.beginRun();
  assert.equal(await b.finishRun(t, [input()]), false);
  assert.equal(await a.finishRun({ ...t }, [input()]), false);
  assert.deepEqual(
    await Promise.all([a.finishRun(t, [input()]), a.finishRun(t, [input()])]),
    [true, false],
  );
  const slow = await a.beginRun();
  db.now += HOUR;
  assert.equal(await a.finishRun(slow, [input()]), false);
  const future = await a.beginRun();
  db.now--;
  assert.equal(await a.finishRun(future, [input()]), false);
  assert.equal(db.read().records.length, 1);
});

test("关闭仍可清空；到 168 小时物理剔除；新窗口时间回拨不能复活过期行", async () => {
  const db = origin(),
    a = await enabled(db),
    b = await enabled(db);
  await add(a);
  db.now += HOUR;
  await add(a, [input("pip")]);
  await a.setEnabled(false);
  db.now = start + 168 * HOUR - 1;
  await b.refresh();
  assert.equal(b.getSnapshot().records.length, 2);
  db.now++;
  await b.refresh();
  assert.deepEqual(
    db.read().records.map((r) => r[2]),
    [2],
  );
  db.now = start;
  await a.refresh();
  assert.deepEqual(
    a.getSnapshot().records.map((r) => r[2]),
    [2],
  );
  const c = db.client();
  await c.refresh();
  assert.equal(c.getSnapshot().status, "clock");
  assert.equal(await c.beginRun(), null);
  await c.clear();
  assert.deepEqual(db.read().records, []);
});

test("裁剪写入失败后本窗口即使时间回拨也不展示或重新写回过期内容", async () => {
  const db = origin(),
    a = await enabled(db);
  await add(a);
  db.now += 168 * HOUR;
  db.fault = "set";
  await a.refresh();
  assert.equal(a.getSnapshot().status, "unavailable");
  db.now = start;
  db.fault = "";
  await a.refresh();
  assert.deepEqual(a.getSnapshot().records, []);
  assert.deepEqual(db.read().records, []);
  assert.equal(await a.beginRun(), null);
});

test("迟到的 storage 通知只提示重读；订阅清理，首次订阅自动刷新", async () => {
  const db = origin(),
    b = await enabled(db);
  await add(b);
  const old = db.raw;
  let hint,
    removed = 0;
  const a = db.client((fn) => {
    hint = fn;
    return () => {
      removed++;
    };
  });
  const stop = a.subscribe(() => {}),
    stop2 = a.subscribe(() => {});
  await new Promise((r) => setImmediate(r));
  assert.equal(a.getSnapshot().records.length, 1);
  await b.clear();
  await hint({ newValue: old });
  assert.deepEqual(a.getSnapshot().records, []);
  assert.deepEqual(db.read().records, []);
  stop();
  assert.equal(removed, 0);
  stop2();
  assert.equal(removed, 1);
});

test("浏览器适配器无 Web Locks 时拒绝降级，不触碰 localStorage", async () => {
  let reads = 0;
  const a = createBrowserHistoryStore({
    navigator: {},
    crypto: { randomUUID: () => "" },
    get localStorage() {
      reads++;
      throw Error("secret");
    },
  });
  await a.refresh();
  await a.setEnabled(true);
  await a.clear();
  assert.equal(a.getSnapshot().status, "unavailable");
  assert.equal(reads, 0);
});

test("图表中部分成功不是零耗时；满三次才显示桶值，刻度只在组内换算", async () => {
  const db = origin(),
    a = await enabled(db);
  await add(a, [input("github", "direct", 1001)]);
  await add(a, [input("github", "direct", 4000)]);
  const partial = input();
  partial.stats.success = 1;
  await add(a, [partial]);
  const [group] = groupHistory(a.getSnapshot().records);
  assert.deepEqual(
    group.points.map(({ count, duration, percent }) => [
      count,
      duration,
      percent,
    ]),
    [
      ["1/3 成功", "不计时", null],
      ["3/3 成功", "≤ 4 秒", 100],
      ["3/3 成功", "≤ 2 秒", 50],
    ],
  );
  assert.equal(group.points[0].iso, new Date(start).toISOString());
});

test("伪浏览器：同名独占锁、事件过滤、全局清空信号与定时刷新，卸载后解除订阅", async () => {
  let raw = null,
    calls = 0,
    tick,
    locked = false;
  const handlers = new Map();
  const on = (key, fn) => handlers.set(key, fn);
  const off = (key, fn) => {
    assert.equal(handlers.get(key), fn);
    handlers.delete(key);
  };
  const host = {
    crypto: { randomUUID: () => "10101010-0000-4000-8000-100000000000" },
    navigator: {
      locks: {
        async request(key, options, fn) {
          assert.equal(key, HISTORY_KEY);
          assert.equal(options.mode, "exclusive");
          calls++;
          locked = true;
          try {
            return fn();
          } finally {
            locked = false;
          }
        },
      },
    },
    localStorage: {
      getItem(key) {
        assert.equal(key, HISTORY_KEY);
        assert.ok(locked);
        return raw;
      },
      setItem(key, value) {
        assert.equal(key, HISTORY_KEY);
        assert.ok(locked);
        raw = value;
      },
    },
    setTimeout(fn, ms) {
      assert.ok(ms > 0 && ms <= HOUR);
      tick = fn;
      return 12;
    },
    clearTimeout(id) {
      assert.equal(id, 12);
      tick = null;
    },
    addEventListener: on,
    removeEventListener: off,
    document: { addEventListener: on, removeEventListener: off },
  };
  const a = createBrowserHistoryStore(host);
  assert.equal(calls, 0);
  const stop = a.subscribe(() => {});
  await a.setEnabled(true);
  await add(a);
  assert.equal(JSON.parse(raw).records.length, 1);
  const prior = calls;
  handlers.get("storage")({ key: "unrelated" });
  assert.equal(calls, prior);
  const old = raw;
  raw = null;
  handlers.get("storage")({ key: null, newValue: old });
  assert.equal(a.getSnapshot().enabled, false);
  handlers.get("storage")({ key: HISTORY_KEY, newValue: old });
  await tick();
  for (const key of ["focus", "visibilitychange", "pageshow"])
    await handlers.get(key)();
  assert.equal(calls, prior + 6);
  assert.equal(raw, null);
  stop();
  assert.equal(handlers.size, 0);
  assert.equal(tick, null);
});

test("授权和开始都绑定操作发起时所见代次；清空前排队的开始不能领到新票", async () => {
  const db = origin(),
    a = await enabled(db),
    b = await enabled(db);
  const [, ticket] = await Promise.all([b.clear(), a.beginRun()]);
  assert.equal(ticket, null);
  await a.setEnabled(false);
  await b.refresh();
  await a.clear();
  assert.equal(await b.setEnabled(true), false);
  assert.equal(db.read().enabled, false);
});

test("损坏状态下的清空不能误删另一个窗口刚刚修复并新写的记录", async () => {
  const db = origin(),
    a = db.client(),
    b = db.client();
  db.raw = "bad";
  await a.refresh();
  await b.refresh();
  await b.clear();
  await b.setEnabled(true);
  await add(b);
  const before = db.raw;
  assert.equal(await a.clear(), false);
  assert.equal(db.raw, before);
  assert.equal(a.getSnapshot().records.length, 1);
});

test("卸载后丢弃快照，排队中的读取不得让下次挂载闪现过期行", async () => {
  const db = origin(),
    a = await enabled(db);
  await add(a);
  const stop = a.subscribe(() => {});
  const queued = a.refresh();
  stop();
  assert.deepEqual(a.getSnapshot().records, []);
  await queued;
  db.now += 168 * HOUR;
  assert.equal(a.getSnapshot().status, "loading");
  const again = a.subscribe(() => {});
  await a.refresh();
  assert.equal(a.getSnapshot().status, "ready");
  assert.deepEqual(a.getSnapshot().records, []);
  again();
});

test("跨窗口过期裁剪后，滞留票据即便恰好回拨到发票时间也不可写入", async () => {
  const db = origin(),
    a = await enabled(db),
    b = await enabled(db);
  await add(a);
  const old = await a.beginRun();
  db.now += 168 * HOUR;
  await b.refresh();
  const pruned = db.raw;
  db.now = start;
  assert.equal(await a.finishRun(old, [input()]), false);
  assert.equal(db.raw, pruned);
  assert.deepEqual(a.getSnapshot().records, []);
});

test("重新读取与失败的历史写入不把另一窗口的新授权或新记录覆盖成默认值", async () => {
  const db = origin(),
    a = await enabled(db),
    b = await enabled(db);
  await a.setEnabled(false);
  await a.setEnabled(true);
  await add(a);
  const good = db.raw;
  db.fault = "get";
  await b.refresh();
  db.fault = "";
  assert.equal(await b.beginRun(), null);
  assert.equal(await b.clear(), false);
  assert.equal(db.raw, good);
  assert.equal(b.getSnapshot().enabled, true);
});

test("平台缺少代次生成能力时，即使持有先前同意也不能继续追加", async () => {
  const db = origin();
  await enabled(db);
  let reads = 0;
  const a = createBrowserHistoryStore({
    navigator: { locks: { request: async (_, __, fn) => fn() } },
    crypto: {},
    get localStorage() {
      reads++;
      return { getItem: () => db.raw };
    },
  });
  await a.refresh();
  assert.equal(a.getSnapshot().status, "unavailable");
  assert.equal(reads, 0);
  assert.equal(await a.beginRun(), null);
});

test("固定 npm 实验显示受限工具版本，其他工具版本保持未知", () => {
  for (let preset = 0; preset < 12; preset++) {
    const [group] = groupHistory([[500000, 1, preset, 0, 0, null]]);
    assert.match(group.label, preset >= 4 ? /限 npm 10\.9\.8/ : /工具版本未知/);
  }
});

test("关闭、清空或换组失败仍作废本窗口在途授权，包括正在排队的提交", async () => {
  for (const action of [(a) => a.setEnabled(false), (a) => a.clear(), (a) => a.setEnvironment(2)]) {
    const db = origin(), a = await enabled(db);
    const ticket = await a.beginRun();
    db.fault = "set";
    assert.equal(await action(a), false);
    db.fault = "";
    await a.refresh();
    assert.equal(await a.finishRun(ticket, [input()]), false);
    assert.equal(db.read().records.length, 0);
    const other = await enabled(db);
    const pending = other.finishRun(await other.beginRun(), [input()]);
    const changing = action(other);
    assert.equal(await pending, false);
    await changing;
    assert.equal(db.read().records.length, 0);
  }
});

test("关闭未保存，同一代次刷新不恢复本窗口授权；重试成功才解除暂停", async () => {
  const db = origin(), a = await enabled(db);
  const pending = a.beginRun();
  db.fault = "set";
  assert.equal(await a.setEnabled(false), false);
  assert.equal(await pending, null);
  db.fault = "";
  await a.refresh();
  assert.equal(a.getSnapshot().status, "paused");
  assert.equal(await a.beginRun(), null);
  assert.equal(await a.setEnabled(false), true);
  assert.equal(await a.setEnabled(true), true);
  assert.ok(await a.beginRun());
});

test("旧窗口不能关闭新代次；清空一并重置环境偏好", async () => {
  const db = origin(), a = await enabled(db), b = await enabled(db);
  await a.setEnabled(false);
  await a.setEnabled(true);
  await a.setEnvironment(2);
  assert.equal(await b.setEnabled(false), false);
  assert.equal(db.read().enabled, true);
  await a.setEnabled(false);
  await a.clear();
  assert.equal(db.read().environment, 0);
});

test("npm runtime history codes are append-only, unknown failures never time a run", () => {
  const groups = groupHistory([4,12,20].map(p => [500000,0,p,0,0,null]));
  assert.match(groups[0].label, /10\.9\.8/);
  assert.match(groups[1].label, /10\.9\.9/);
  assert.match(groups[2].label, /未知/);
});
