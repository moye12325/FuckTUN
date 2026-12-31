import { useLanguage, useText } from "./Language";
import { useState, useRef } from "react";
import { BenchmarkHistory } from "./BenchmarkHistory";
import { createBrowserHistoryStore } from "./historyStore";
import { collectHistory } from "./collectHistory";
import { api, validPort, type Tool } from "./api";
import {
  Clock3,
  Play,
  Square,
  ArrowRight,
  FlaskConical,
  GitBranch,
  Package,
  Trash2,
} from "lucide-react";
import { labCases, registryHost, type LabMode } from "./lab";
import { stats, compare, matrix } from "./stats";
import {
  labPlan,
  trafficBudget,
  runPlan,
  labError,
  batchProgress,
  type Outcome,
  type Pair,
  type Step,
} from "./labRun";
import { baseline, batchKey, type LabScan } from "./labBaseline";
import { LabExport } from "./LabExport";
import { reportData } from "./labReport";
import { suggestion } from "./labAdvice";
import "./lab.css";

export type Native = Exclude<Tool, "shell">;
const targets = [
  ["github", "git", "GitHub", "cli / cli"],
  ["gitlab", "git", "GitLab", "gitlab-org / gitlab-runner"],
  ["claude", "npm", "Claude Code", "@anthropic-ai/claude-code"],
  ["codex", "npm", "Codex", "@openai/codex"],
  ["gemini", "npm", "Gemini CLI", "@google/gemini-cli"],
  ["pip", "pip", "pip", "NumPy · PyPI"],
  ["pnpm-meta", "resource", "pnpm", "curl · npm / pnpm"],
  ["uv-meta", "resource", "uv", "curl · PyPI / idna"],
  ["cargo-index", "resource", "Cargo", "curl · crates.io / serde"],
  ["conda", "conda", "Conda", "pkgs/main · win-64"],
] as const;
const desc = {
  resource:
    "仅用 Windows curl 读取固定公共元数据，单次最多 20 秒。不运行包管理器，不代表安装速度。",
  git: "Git HTTPS 浅克隆 · 深度 1，不检出文件。速率按 pack 大小估算。",
  npm: "npm 隔离冷安装 · 按 npm 默认策略选择版本，禁用脚本。不更新已安装的 CLI。每轮会下载两份依赖，可能超过数百 MB。",
  pip: "python -m pip download · 只下载 NumPy wheel，不装依赖，不影响当前环境。",
  conda:
    "Windows curl 下载 Anaconda 官方压缩索引 · 不含 conda install 的求解和安装。",
} as const;
const shortId = (id: string) => (id.length > 44 ? id.slice(0, 24) + "…" : id);
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
type Batch = {
  key: string;
  stamp: string;
  pairs: Record<string, Pair>;
  status: "running" | Outcome;
};
export function Bench({
  port,
  setPort,
  testing,
  scanning,
  visiblePage,
  busy,
  target,
  labMode,
  setLabMode,
  scan,
  npmSource,
  choose,
  settings,
}: {
  port: string;
  setPort: (p: string) => void;
  testing: boolean;
  scanning: boolean;
  visiblePage: boolean;
  busy: (b: boolean) => boolean;
  target: string;
  labMode: LabMode;
  setLabMode: (mode: LabMode) => void;
  scan: LabScan;
  npmSource?: string | null;
  choose: (s: string) => void;
  settings: (tool: Native) => void;
}) {
  const t = useText();
  const language = useLanguage();
  const failure = (value: string) => t(labError(value));
  const [history] = useState(createBrowserHistoryStore);
  const [simulate, setSimulate] = useState(false);
  const [locked, setLocked] = useState(false);
  const [light, setLight] = useState(true);
  const [rounds, repeat] = useState(1);
  const [runs, setRuns] = useState<Record<string, Batch>>({});
  const [current, setCurrent] = useState<Step>();
  const [stopping, setStopping] = useState(false);
  const cancel = useRef(false);
  const visible = targets.filter(([id, tool]) =>
    target === "all" ? tool === "git" : target === id,
  );
  const tool = visible[0][1];
  const host = registryHost(npmSource);
  const npm = tool === "npm";
  const refs = tool === "git" && light;
  const paired = npm && labMode === "dual";
  const upgrade = target === "claude" && simulate;
  const cases = visible.flatMap(([id, tool, name, detail]) =>
    labCases(id, labMode, npmSource, upgrade, port, rounds, refs).map((c) => ({
      ...c,
      tool,
      name,
      detail,
    })),
  );
  const plan = labPlan(cases, rounds);
  const budget = trafficBudget(plan);
  const key = batchKey(scan.rev, cases);
  // One last batch per task combination, never join old and new repositories.
  const slot = cases.map((c) => c.id).join("|") + (npm ? labMode : "");
  const batch = runs[slot]?.key === key ? runs[slot] : undefined;
  function update(next: Batch | ((prev: Batch) => Batch)) {
    setRuns((old) => ({
      ...old,
      [slot]: typeof next === "function" ? next(old[slot]) : next,
    }));
  }
  const results = batch?.pairs ?? {};
  const progress = batchProgress(Object.values(results));
  const complete = batch?.status === "complete";
  const series = cases.flatMap(({ key }) => [
    stats(results[key]?.direct ?? [], upgrade),
    stats(results[key]?.proxy ?? [], upgrade),
  ]);
  const report =
    complete &&
    reportData(
      cases.map((item) => item.id),
      series,
      rounds,
      language === "en",
    );
  const scale = Math.max(1, ...series.map((s) => s.ms ?? 0));
  async function run(approved: boolean) {
    if (!visiblePage || !budget.allowed || (budget.heavy && !approved)) return;
    if (!plan.length || testing || scanning || !validPort(port) || !busy(true))
      return;
    cancel.current = false;
    setStopping(false);
    const pairs: Record<string, Pair> = {};
    for (const item of cases) pairs[item.key] = { direct: [], proxy: [] };
    const start: Batch = {
      key,
      stamp: new Date().toLocaleTimeString(),
      pairs,
      status: "running",
    };
    update(start);
    try {
      const capture = collectHistory(history, cases, rounds);
      const status = await runPlan(
        plan,
        Number(port),
        api,
        () => cancel.current,
        setCurrent,
        (step, sample) => {
          const { id, key, mode } = step;
          capture?.push(id, mode, sample);
          update((previous) => {
            const pair = previous.pairs[key];
            return {
              ...previous,
              pairs: {
                ...previous.pairs,
                [key]: { ...pair, [mode]: [...pair[mode], sample] },
              },
            };
          });
        },
        approved,
      );
      update((previous) => ({ ...previous, status }));
      if (status === "complete") void capture?.finish();
    } catch {
      update((previous) => ({ ...previous, status: "unavailable" }));
    } finally {
      busy(false);
      setCurrent(undefined);
      setStopping(false);
    }
  }
  const task = upgrade
    ? t("模拟升级")
    : refs
      ? t("检查仓库连接")
      : tool === "git"
        ? t("浅克隆对照")
        : npm
          ? t("隔离冷安装")
          : visible[0][2];
  return (
    <div className="lab">
      <section className="labSetup">
        <div className="labTitle">
          <h2>
            <FlaskConical />
            {t("任务对照")}
          </h2>
          <p>{t("比较同一任务的两种代理参数，不改变你的配置。")}</p>
        </div>
        <div
          className="tabs labTabs labTargets"
          role="group"
          aria-label={t("实验任务")}
        >
          {[
            ["all", t("Git 对照")],
            ...targets.map(([id, , name]) => [id, name]),
          ].map(([id, name]) => (
            <button
              key={id}
              aria-pressed={target === id}
              className={target === id ? "active" : ""}
              onClick={() => choose(id)}
              disabled={testing}
            >
              {name}
            </button>
          ))}
        </div>
        {tool === "git" && (
          <div className="tabs labTabs" role="group" aria-label="Git HTTPS">
            {[true, false].map((on) => (
              <button
                key={String(on)}
                disabled={testing}
                className={on === light ? "active" : ""}
                aria-pressed={on === light}
                onClick={() => setLight(on)}
              >
                {on ? t("检查仓库连接") : t("浅克隆对照")}
              </button>
            ))}
          </div>
        )}
        {npm && (
          <div className="labChoices">
            <div className="tabs labTabs" role="group" aria-label={t("软件源")}>
              {(
                [
                  ["official", t("官方基准")],
                  ["current", t("当前源对照")],
                  ["dual", t("双源对照")],
                ] as const
              ).map(([id, name]) => (
                <button
                  key={id}
                  disabled={testing || (id === "current" && !host)}
                  aria-pressed={labMode === id}
                  className={labMode === id ? "active" : ""}
                  onClick={() => setLabMode(id)}
                >
                  {name}
                </button>
              ))}
            </div>
            {target === "claude" && (
              <div
                className="tabs labTabs"
                role="group"
                aria-label={t("实验任务")}
              >
                {([false, true] as const).map((on) => (
                  <button
                    key={String(on)}
                    disabled={testing}
                    aria-pressed={upgrade === on}
                    className={upgrade === on ? "active" : ""}
                    onClick={() => setSimulate(on)}
                  >
                    {on ? t("模拟升级") : t("隔离冷安装")}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {plan.length > 0 && (
          <p>
            {upgrade
              ? t(
                  "Claude Code 2.1.357 → 2.1.358 · 独立准备旧版，换空缓存后只计升级耗时。{rounds} 轮共 {count} 次准备和同样次数的升级，可能超过 1 GB。禁用脚本，不改本机 CLI。",
                  { rounds, count: plan.length },
                )
              : refs
                ? t(
                    "Git ls-remote · 只查远端提交，不下载仓库。每次最多 15 秒，不代表克隆速度。",
                  )
                : paired
                  ? t(
                      "npm 隔离冷安装 · 每轮下载四份依赖，{rounds} 轮共 {count} 次，可能超过 1 GB。禁用脚本，不更新本机 CLI。",
                      { rounds, count: plan.length },
                    )
                  : t(desc[tool])}
          </p>
        )}
        {npm && (
          <div className="labEvidence">
            {host && (
              <span>{t("上次扫描 · 用户默认源：{host}", { host })}</span>
            )}
            {plan.length ? (
              <span>
                {t(
                  "支持 Node 22.22.3 + npm 10.9.8 或 Node 22.23.5 + npm 10.9.9。隔离安装，阻止跨站下载。",
                )}
              </span>
            ) : (
              <span className="warn">
                {t(
                  "当前源不可用：需在用户 .npmrc 明确指定受支持的公共源，且无作用域、覆盖或受保护项。",
                )}
                {t(" 请重新扫描或手动选择基准。")}
              </span>
            )}
          </div>
        )}
        {plan.length > 0 && (
          <div className="labMeta">
            <b>
              {t("{groups} 组 × {rounds} 轮 · 共 {count} 次", {
                groups: cases.length * 2,
                rounds,
                count: plan.length,
              })}
            </b>
            {!refs && tool !== "resource" && (
              <span>{t("每阶段最多 120 秒。")}</span>
            )}
            <span>
              {rounds === 1
                ? t("单轮耗时仅供参考，不排名")
                : t("三轮交替顺序，全部成功且起点和产物一致才比较。")}
            </span>
          </div>
        )}
        {plan.length > 0 && !budget.allowed ? (
          <p className="warn">
            {t(
              "每批最多 12 个阶段，模拟升级包含准备和升级。请选择 1 轮或单个源。",
            )}
          </p>
        ) : (
          budget.heavy && (
            <p className="warn">
              {t(
                "共 {count} 个下载阶段，可能占满共享带宽。不限制流量或网速，游戏中建议稍后再测。",
                { count: budget.stages },
              )}
            </p>
          )
        )}
        <div className="controls">
          <select
            aria-label={t("轮数")}
            value={rounds}
            disabled={testing}
            onChange={(e) => repeat(Number(e.target.value))}
          >
            <option value="1">{t("快速 · 1 轮")}</option>
            <option value="3">{t("中位数 · 3 轮")}</option>
          </select>
          <div className="address">
            <span>127.0.0.1 :</span>
            <input
              aria-label={t("测速代理端口")}
              value={port}
              maxLength={5}
              placeholder={t("端口")}
              disabled={testing}
              onChange={(e) => setPort(e.target.value)}
            />
          </div>
          {testing ? (
            <button
              disabled={stopping}
              onClick={() => {
                cancel.current = true;
                setStopping(true);
                // Do not advance to another step even if the cancellation IPC fails.
                void api.cancel().catch(() => {});
              }}
            >
              <Square />
              {stopping ? t("正在停止…") : t("停止测速")}
            </button>
          ) : (
            <StartBatch
              key={key}
              heavy={budget.heavy}
              disabled={
                !visiblePage || scanning || !validPort(port) || !budget.allowed
              }
              run={run}
            />
          )}
        </div>
        {!validPort(port) && (
          <p className="warn">{t("请输入 1–65535 之间的端口。")}</p>
        )}
      </section>
      {batch && (
        <section className="labProgress" role="status">
          <div className="labTitle">
            <h2>
              <Clock3 />
              {batch.status === "cancelled"
                ? t("已取消")
                : batch.status === "unavailable"
                  ? t("测速服务不可用")
                  : complete
                    ? t("实验完成")
                    : stopping
                      ? t("正在停止…")
                      : current
                        ? t("测试中")
                        : t("准备实验…")}
            </h2>
            <span>
              {task} · {batch.stamp}
            </span>
            <b>
              {t("成功 {success} · 失败 {failed} · 未完成 {left}", {
                ...progress,
                left: plan.length - progress.done,
              })}
            </b>
          </div>
          <progress
            aria-label={t("本次实验")}
            value={progress.done}
            max={plan.length}
          />
          {complete && rounds === 3 && (npm || (tool === "git" && !refs)) && (
            <label className="labLock">
              <input
                type="checkbox"
                checked={locked}
                onChange={(e) => setLocked(e.target.checked)}
              />
              {t("本次会话锁定路径，不提示优化建议")}
            </label>
          )}
          {report && <LabExport key={key} report={report} />}
          {complete && paired && <b>{matrix(series, rounds, t)}</b>}
          {complete && (
            <p>{t("先看成功次数，再看耗时。条形越短，成功样本耗时越少。")}</p>
          )}
        </section>
      )}
      {cases.map(({ id, tool, name, detail, key, registry }, index) => {
        const base = baseline({ id, registry }, scan, port, npmSource);
        const pair = results[key];
        const a = series[index * 2],
          b = series[index * 2 + 1];
        const advice = suggestion({
          id,
          baseline: base,
          locked,
          complete,
          rounds,
          pair: [a, b],
          dual: paired ? series : undefined,
        });
        const max = paired ? scale : Math.max(1, a.ms ?? 0, b.ms ?? 0);
        const active = current?.key === key;
        const verdict = complete && !paired ? compare(a, b, rounds, t) : "";
        return (
          <section className={pair ? "sample" : "sample labPreview"} key={id}>
            <h2>
              {tool === "git" ? <GitBranch /> : <Package />}
              {name}
              <small>{detail}</small>
              {registry && (
                <small>
                  {registry.includes("npmmirror")
                    ? t("npmmirror 镜像")
                    : t("npm 官方源")}
                  {npmSource === registry ? t(" · 与用户默认源一致") : ""}
                </small>
              )}
              {(active || verdict) && (
                <b className="labVerdict">{active ? t("测试中") : verdict}</b>
              )}
            </h2>
            {(tool === "git" || tool === "npm") && (
              <small className="labBaseline">
                {base === "proxy"
                  ? t("用户配置：代理 · 候选：直连")
                  : base === "direct"
                    ? t("用户配置：直连 · 候选：代理")
                    : t("无法匹配用户配置，仅对照参数。")}
                {base && t(" 依据上次扫描，不含项目或命令行覆盖。")}
              </small>
            )}
            {!pair && (
              <div className="labPaths">
                <span>{t("直连参数")}</span>
                <span>{t("代理参数")}</span>
              </div>
            )}
            {pair &&
              (["direct", "proxy"] as const).map((mode, i) => {
                const data = pair?.[mode] ?? [];
                const s = i ? b : a;
                const live = active && current.mode === mode;
                return (
                  <div key={mode} className={"series " + mode}>
                    <b>{i ? t("代理参数") : t("直连参数")}</b>
                    <div>
                      <div className={"track " + (live ? "running" : "")}>
                        <div
                          style={{ width: `${((s.ms ?? 0) / max) * 100}%` }}
                        />
                      </div>
                      <small>
                        {live
                          ? t("第 {round} 轮 · 正在请求…", {
                              round: current.round,
                            })
                          : data.length > 1 &&
                              typeof data[0] === "string" &&
                              data.every((item) => item === data[0])
                            ? `${failure(data[0])} × ${data.length}`
                            : !data.length
                              ? batch && !testing
                                ? t("未完成")
                                : t("等待测试")
                              : data
                                  .map((x) =>
                                    typeof x === "string"
                                      ? failure(x)
                                      : seconds(x.ms),
                                  )
                                  .join("  /  ")}
                      </small>
                    </div>
                    <div className="labCount">
                      <b className={s.success < s.attempts ? "warn" : ""}>
                        {s.success}/{rounds}
                      </b>
                      <small>{t("成功")}</small>
                    </div>
                    <div className="rate">
                      {s.ms ? seconds(s.ms) : "—"}
                      <small>
                        {rounds === 3
                          ? t("成功样本中位数")
                          : upgrade
                            ? t("升级耗时")
                            : t("总耗时")}
                      </small>
                    </div>
                  </div>
                );
              })}
            {pair && batch && (
              <div className="record">
                127.0.0.1:{port} ·{" "}
                {complete && b.verified && b.success === rounds
                  ? t("代理组对端与指定端口一致，直连组首跳未知")
                  : t("按参数分组，首跳未知")}
                {t(" · Clash 出站未知")}
                {!testing && tool !== "resource" && (
                  <button className="plain" onClick={() => settings(tool)}>
                    {t("查看代理规则")}
                    <ArrowRight />
                  </button>
                )}
              </div>
            )}
            {advice && (
              <details className="labAdvice">
                <summary>
                  {t("预览优化建议 · 本次中位耗时少 {delta}%", {
                    delta: advice.delta,
                  })}
                </summary>
                <p>
                  {t(
                    "上次扫描对应组：{from} {before} → 建议复测：{to} {after}",
                    {
                      from:
                        advice.from === "proxy" ? t("代理参数") : t("直连参数"),
                      to: advice.to === "proxy" ? t("代理参数") : t("直连参数"),
                      before: seconds(advice.before),
                      after: seconds(advice.after),
                    },
                  )}
                </p>
                <p>
                  {tool === "npm"
                    ? t(
                        "保持软件源不变，仅复测这个源的直连参数。不要关闭全局代理或删除已有排除项。",
                      )
                    : t(
                        "仅复测该站点的 HTTPS 浅克隆参数。未核实 Git 首跳，不推断其他仓库或 SSH。",
                      )}
                </p>
                <small>
                  {t(
                    "三轮同产物，至少少用 10% 且节省 100 毫秒。只读预览，不会改配置。",
                  )}
                </small>
              </details>
            )}
            {pair && a.attempts + b.attempts > 0 && (
              <details>
                <summary>{t("每轮详情")}</summary>
                {(["direct", "proxy"] as const).flatMap((mode) =>
                  pair[mode].map((x, i) => (
                    <p key={mode + i}>
                      {i + 1} ·{" "}
                      {mode === "proxy" ? t("代理参数") : t("直连参数")} ·{" "}
                      {typeof x !== "string" &&
                        x.start &&
                        x.setup_ms !== undefined &&
                        t("准备 {time} · {start} → 升级 ", {
                          time: seconds(x.setup_ms),
                          start: shortId(x.start),
                        })}
                      {typeof x === "string"
                        ? failure(x)
                        : `${x.npm ? `npm ${x.npm} · ` : ""}${seconds(x.ms)} · ${shortId(x.commit)} ${x.bytes ? ` · ${(x.bytes / 1048576).toFixed(2)} MiB · ${(((x.bytes / 1048576) * 1000) / x.ms).toFixed(2)} MiB/s` : ""}`}
                    </p>
                  )),
                )}
              </details>
            )}
          </section>
        );
      })}
      <p className="help">
        {target === "all" && t("只比较同一仓库内的两组结果。")}
        {refs && t("远端查询仅在本次窗口展示，不计入克隆历史。")}
        {!batch && t("按参数分组，首跳未知")}
        {!batch && t(" · Clash 出站未知")}
      </p>
      {Object.keys(runs).length > 0 && !testing && (
        <button className="plain clear" onClick={() => setRuns({})}>
          <Trash2 />
          {t("清空本次记录")}
        </button>
      )}
      <BenchmarkHistory store={history} />
    </div>
  );
}

// A changed batch, hidden page or pending scan discards consent. No sticky opt-in.
function StartBatch({
  heavy,
  disabled,
  run,
}: {
  heavy: boolean;
  disabled: boolean;
  run: (approved: boolean) => void;
}) {
  const t = useText();
  if (disabled || !heavy)
    return (
      <button
        className="primary"
        disabled={disabled}
        onClick={() => run(false)}
      >
        <Play />
        {t("开始对照测速")}
      </button>
    );
  return <ConfirmDownload run={run} />;
}
function ConfirmDownload({ run }: { run: (approved: boolean) => void }) {
  const t = useText();
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <button className="primary" onClick={() => setConfirm(true)}>
        <Play />
        {t("开始对照测速")}
      </button>
    );
  return (
    <>
      <button onClick={() => setConfirm(false)}>{t("取消")}</button>
      <button
        className="primary"
        onClick={() => {
          setConfirm(false);
          run(true);
        }}
      >
        {t("确认本次下载")}
      </button>
    </>
  );
}
