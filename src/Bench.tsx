import { useText } from "./Language";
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
  Trash2,
} from "lucide-react";
import { labCases, type LabMode } from "./lab";
import { stats, compare, matrix, checkedSample, type Attempt } from "./stats";

export type Native = Exclude<Tool, "clash" | "shell">;
const targets = [
  ["github", "git", "GitHub", "cli / cli"],
  ["gitlab", "git", "GitLab", "gitlab-org / gitlab-runner"],
  ["claude", "npm", "Claude Code", "@anthropic-ai/claude-code"],
  ["codex", "npm", "Codex", "@openai/codex"],
  ["gemini", "npm", "Gemini CLI", "@google/gemini-cli"],
  ["pip", "pip", "pip", "NumPy · PyPI"],
  ["conda", "conda", "Conda", "pkgs/main · win-64"],
] as const;
const desc = {
  git: "Git HTTPS 浅克隆 · 深度 1，不检出文件。速率按 pack 大小估算。",
  npm: "npm 隔离冷安装 · 按 npm 默认策略选择版本，禁用脚本。不更新已安装的 CLI。每轮会下载两份依赖，可能超过数百 MB。",
  pip: "python -m pip download · 只下载 NumPy wheel，不装依赖，不影响当前环境。",
  conda:
    "Windows curl 下载 Anaconda 官方压缩索引 · 不含 conda install 的求解和安装。",
} as const;
const shortId = (id: string) => (id.length > 44 ? id.slice(0, 24) + "…" : id);
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
type Pair = {
  direct: Attempt[];
  proxy: Attempt[];
  stamp: string;
  port: string;
  rounds: number;
};
export function Bench({
  port,
  setPort,
  testing,
  scanning,
  busy,
  target,
  labMode,
  setLabMode,
  npmSource,
  choose,
  settings,
}: {
  port: string;
  setPort: (p: string) => void;
  testing: boolean;
  scanning: boolean;
  busy: (b: boolean) => boolean;
  target: string;
  labMode: LabMode;
  setLabMode: (mode: LabMode) => void;
  npmSource?: string | null;
  choose: (s: string) => void;
  settings: (tool: Native) => void;
}) {
  const t = useText();
  const failure = (value: string) =>
    value === "已取消" ||
    value === "测速服务不可用" ||
    value === "样本与预设或参数组不一致"
      ? t(value)
      : t("测速失败");
  const [history] = useState(createBrowserHistoryStore);
  const [simulate, setSimulate] = useState(false);
  const [rounds, repeat] = useState(1);
  const [results, update] = useState<Record<string, Pair>>({});
  const [current, set] = useState("");
  const cancel = useRef(false);
  const visible = targets.filter(([id, tool]) =>
    target === "all" ? tool === "git" : target === id,
  );
  const npm = visible[0][1] === "npm";
  const paired = npm && labMode === "dual";
  const upgrade = target === "claude" && simulate;
  const cases = visible.flatMap(([id, tool, name, detail]) =>
    labCases(id, labMode, npmSource, upgrade, port, rounds).map((c) => ({
      ...c,
      tool,
      name,
      detail,
    })),
  );
  const series = cases.flatMap(({ key }) => [
    stats(results[key]?.direct ?? [], upgrade),
    stats(results[key]?.proxy ?? [], upgrade),
  ]);
  const scale = Math.max(1, ...series.map((s) => s.ms ?? 0));
  const batch = cases.length ? results[cases[0].key] : undefined;
  async function run() {
    if (!cases.length || testing || !validPort(port)) return;
    if (scanning || !busy(true)) return;
    cancel.current = false;
    const stamp = new Date().toLocaleTimeString();
    const fresh: Record<string, Pair> = {};
    for (const { key } of cases)
      fresh[key] = { direct: [], proxy: [], stamp, port, rounds };
    update((r) => ({ ...r, ...fresh }));
    try {
      const capture = collectHistory(history, cases, rounds);
      const ticket = await api.ticket();
      if (cancel.current) {
        update((r) => ({
          ...r,
          [cases[0].key]: { ...fresh[cases[0].key], direct: ["已取消"] },
        }));
        return;
      }
      for (let round = 0; round < rounds; round++) {
        for (const { id, key } of round % 2 ? [...cases].reverse() : cases) {
          const order: ("direct" | "proxy")[] =
            round % 2 ? ["proxy", "direct"] : ["direct", "proxy"];
          for (const mode of order) {
            if (cancel.current) return;
            set(id + mode);
            let sample: Attempt;
            try {
              const expected = mode === "proxy" ? Number(port) : null;
              sample = checkedSample(
                id,
                expected,
                await api.run(id, expected, ticket),
              );
            } catch {
              sample = "测速失败";
            }
            if (cancel.current) sample = "已取消";
            else capture?.push(id, mode, sample);
            update((r) => ({
              ...r,
              [key]: { ...r[key], [mode]: [...r[key][mode], sample] },
            }));
          }
        }
      }
      if (!cancel.current) void capture?.finish();
    } catch {
      update((r) => ({
        ...r,
        [cases[0].key]: { ...fresh[cases[0].key], direct: ["测速服务不可用"] },
      }));
    } finally {
      busy(false);
      set("");
    }
  }
  return (
    <>
      <div className="tabs labTabs">
        {[
          ["all", t("Git 对照")],
          ...targets.map(([id, , name]) => [id, name]),
        ].map(([id, name]) => (
          <button
            key={id}
            className={target === id ? "active" : ""}
            onClick={() => choose(id)}
            disabled={testing}
          >
            {name}
          </button>
        ))}
      </div>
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
                disabled={testing || (id === "current" && !npmSource)}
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
            onClick={() => {
              cancel.current = true;
              api.cancel();
            }}
          >
            <Square />
            {t("停止测速")}
          </button>
        ) : (
          <button
            className="primary"
            onClick={run}
            disabled={scanning || !validPort(port) || !cases.length}
          >
            <Play />
            {t("开始对照测速")}
          </button>
        )}
      </div>
      <p>
        {upgrade
          ? t(
              "Claude Code 2.1.357 → 2.1.358 · 独立准备旧版，换空缓存后只计升级耗时。{rounds} 轮共 {count} 次准备和同样次数的升级，可能超过 1 GB。禁用脚本，不改本机 CLI。",
              { rounds, count: rounds * cases.length * 2 },
            )
          : paired
            ? t(
                "npm 隔离冷安装 · 每轮下载四份依赖，{rounds} 轮共 {count} 次，可能超过 1 GB。禁用脚本，不更新本机 CLI。",
                { rounds, count: rounds * 4 },
              )
            : t(desc[visible[0][1]])}
      </p>
      {npm && (
        <div className="labEvidence">
          <span>
            {npmSource
              ? t("上次扫描 · 用户默认源：{host}", {
                  host: new URL(npmSource).hostname,
                })
              : t(
                  "当前源不可用：需在用户 .npmrc 明确指定受支持的公共源，且无作用域、覆盖或受保护项。",
                )}
            {cases.length
              ? t(
                  " · 限 Node 22.22.3 / npm 10.9.8，跨站下载会被阻止。按参数分组，不复现项目配置，不证明首跳或 Clash 出站。",
                )
              : t(" 请重新扫描或手动选择基准。")}
          </span>
          {paired && (
            <b role="status">
              {testing
                ? t("正在对照…")
                : batch
                  ? matrix(series, batch.rounds)
                  : t("单轮仅供参考，3 轮均成功且产物一致才排名。")}
            </b>
          )}
        </div>
      )}
      {cases.map(({ id, tool, name, detail, key, registry }, index) => {
        const pair = results[key];
        const a = series[index * 2],
          b = series[index * 2 + 1];
        const max = paired ? scale : Math.max(1, a.ms ?? 0, b.ms ?? 0);
        const active = current === id + "direct" || current === id + "proxy";
        const verdict =
          pair && !active && !paired ? compare(a, b, pair.rounds) : "";
        return (
          <section className="sample" key={id}>
            <h2>
              <FlaskConical />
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
              <strong>{active ? t("测试中") : verdict}</strong>
            </h2>
            {(["direct", "proxy"] as const).map((mode, i) => {
              const data = pair?.[mode] ?? [];
              const s = i ? b : a;
              const live = current === id + mode;
              return (
                <div key={mode} className={"series " + mode}>
                  <b>{i ? t("代理参数") : t("直连参数")}</b>
                  <div>
                    <div className={"track " + (live ? "running" : "")}>
                      <div style={{ width: `${((s.ms ?? 0) / max) * 100}%` }} />
                    </div>
                    <small>
                      {live
                        ? t("第 {round} 轮 · 正在请求…", {
                            round: data.length + 1,
                          })
                        : !data.length
                          ? t("等待测试")
                          : data
                              .map((x) =>
                                typeof x === "string"
                                  ? failure(x)
                                  : seconds(x.ms),
                              )
                              .join("  /  ")}
                    </small>
                  </div>
                  <div className="rate">
                    {s.ms ? seconds(s.ms) : "—"}
                    <small>
                      {pair
                        ? `${s.success}/${pair.rounds} ${t("成功")}${pair.rounds === 3 && s.success === 3 ? t(" · 中位数") : ""}`
                        : upgrade
                          ? t("升级耗时")
                          : t("总耗时")}
                    </small>
                  </div>
                </div>
              );
            })}
            {pair && (
              <div className="record">
                {pair.stamp} · :{pair.port} · {pair.rounds} {t("轮 ·")}{" "}
                {tool === "conda" && b.verified && b.success === pair.rounds
                  ? t("代理组对端与指定端口一致，直连组首跳未知")
                  : t("按参数分组，首跳未知")}
                {t(" · Clash 出站未知")}
                {!testing && (
                  <button className="plain" onClick={() => settings(tool)}>
                    {t("查看代理规则")}
                    <ArrowRight />
                  </button>
                )}
              </div>
            )}
            {pair && (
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
                        `准备 ${seconds(x.setup_ms)} · ${shortId(x.start)} → 升级 `}
                      {typeof x === "string"
                        ? failure(x)
                        : `${seconds(x.ms)} · ${shortId(x.commit)} ${x.bytes ? ` · ${(x.bytes / 1048576).toFixed(2)} MiB · ${(((x.bytes / 1048576) * 1000) / x.ms).toFixed(2)} MiB/s` : ""}`}
                    </p>
                  )),
                )}
              </details>
            )}
          </section>
        );
      })}
      <p className="help">
        <Clock3 />
        {t(
          "条形越短越快。每轮交替顺序，每阶段上限 120 秒。仅按参数分组，Clash 出站未知。单轮仅供参考；三轮成功、起点与产物一致才比较。",
        )}
      </p>
      {Object.keys(results).length > 0 && !testing && (
        <button className="plain clear" onClick={() => update({})}>
          <Trash2 />
          {t("清空本次记录")}
        </button>
      )}
      <BenchmarkHistory store={history} />
    </>
  );
}
