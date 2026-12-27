import { useState, useRef } from "react";
import { api, validPort, type Tool } from "./api";
import {
  Clock3,
  Play,
  Square,
  ArrowRight,
  FlaskConical,
  Trash2,
} from "lucide-react";
import { stats, compare, matrix, type Attempt } from "./stats";

export type Native = Exclude<Tool, "clash">;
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
  npm: "npm 隔离冷安装 · 最新版，禁用脚本。不更新已安装的 CLI。每轮会下载两份依赖，可能超过数百 MB。",
  pip: "python -m pip download · 只下载 NumPy wheel，不装依赖，不影响当前环境。",
  conda:
    "Windows curl 下载 Anaconda 官方压缩索引 · 不含 conda install 的求解和安装。",
};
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
  busy,
  target,
  dual,
  setDual,
  npmSource,
  choose,
  settings,
}: {
  port: string;
  setPort: (p: string) => void;
  testing: boolean;
  busy: (b: boolean) => void;
  target: string;
  dual: boolean;
  setDual: (on: boolean) => void;
  npmSource?: string | null;
  choose: (s: string) => void;
  settings: (tool: Native) => void;
}) {
  const [rounds, repeat] = useState(1);
  const [results, update] = useState<Record<string, Pair>>({});
  const [current, set] = useState("");
  const cancel = useRef(false);
  const visible = targets.filter(([id, tool]) =>
    target === "all" ? tool === "git" : target === id,
  );
  const npm = visible[0][1] === "npm";
  const paired = npm && dual;
  const cases = visible.flatMap(([id, tool, name, detail]) => {
    const base = {
      id,
      tool,
      name,
      detail,
      key: paired ? `dual:${id}` : id,
      registry: tool === "npm" ? "https://registry.npmjs.org/" : "",
    };
    return paired
      ? [
          base,
          {
            ...base,
            id: `${id}-mirror`,
            key: `dual:${id}-mirror`,
            registry: "https://registry.npmmirror.com/",
          },
        ]
      : [base];
  });
  const series = cases.flatMap(({ key }) => [
    stats(results[key]?.direct ?? []),
    stats(results[key]?.proxy ?? []),
  ]);
  const scale = Math.max(1, ...series.map((s) => s.ms ?? 0));
  const batch = results[cases[0].key];
  async function run() {
    cancel.current = false;
    busy(true);
    const stamp = new Date().toLocaleTimeString();
    const fresh: Record<string, Pair> = {};
    for (const { key } of cases)
      fresh[key] = { direct: [], proxy: [], stamp, port, rounds };
    update((r) => ({ ...r, ...fresh }));
    try {
      for (let round = 0; round < rounds; round++) {
        for (const { id, key } of round % 2 ? [...cases].reverse() : cases) {
          const order: ("direct" | "proxy")[] =
            round % 2 ? ["proxy", "direct"] : ["direct", "proxy"];
          for (const mode of order) {
            if (cancel.current) return;
            set(id + mode);
            let sample: Attempt;
            try {
              sample = await api.run(
                id,
                mode === "proxy" ? Number(port) : null,
              );
            } catch (e) {
              sample = String(e);
            }
            update((r) => ({
              ...r,
              [key]: { ...r[key], [mode]: [...r[key][mode], sample] },
            }));
          }
        }
      }
    } finally {
      busy(false);
      set("");
    }
  }
  return (
    <>
      <div className="tabs labTabs">
        {[
          ["all", "Git 对照"],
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
        <div className="tabs labTabs">
          <button
            disabled={testing}
            className={!dual ? "active" : ""}
            onClick={() => setDual(false)}
          >
            官方基准
          </button>
          <button
            disabled={testing}
            className={dual ? "active" : ""}
            onClick={() => setDual(true)}
          >
            双源对照
          </button>
        </div>
      )}
      <div className="controls">
        <select
          aria-label="轮数"
          value={rounds}
          disabled={testing}
          onChange={(e) => repeat(Number(e.target.value))}
        >
          <option value="1">快速 · 1 轮</option>
          <option value="3">中位数 · 3 轮</option>
        </select>
        <div className="address">
          <span>127.0.0.1 :</span>
          <input
            aria-label="测速代理端口"
            value={port}
            maxLength={5}
            placeholder="端口"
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
            停止测速
          </button>
        ) : (
          <button className="primary" onClick={run} disabled={!validPort(port)}>
            <Play />
            开始对照测速
          </button>
        )}
      </div>
      <p>
        {paired
          ? `npm 隔离冷安装 · 每轮下载四份依赖，${rounds} 轮共 ${rounds * 4} 次，可能超过 1 GB。禁用脚本，不更新本机 CLI。`
          : desc[visible[0][1]]}
      </p>
      {npm && (
        <div className="labEvidence">
          <span>
            识别的默认源：{npmSource ? new URL(npmSource).hostname : "未确认"} ·
            不复现项目配置，未核实首跳或 Clash 出站。
          </span>
          {paired && (
            <b role="status">
              {testing
                ? "正在对照…"
                : batch
                  ? matrix(series, batch.rounds)
                  : "单轮仅供参考，3 轮均成功且产物一致才排名。"}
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
        const checked = tool === "git" || tool === "conda";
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
                    ? "npmmirror 镜像"
                    : "npm 官方源"}
                  {npmSource === registry ? " · 与识别源一致" : ""}
                </small>
              )}
              <strong>
                {active
                  ? "测试中"
                  : verdict && checked && (!a.verified || !b.verified)
                    ? "首跳未确认"
                    : verdict}
              </strong>
            </h2>
            {(["direct", "proxy"] as const).map((mode, i) => {
              const data = pair?.[mode] ?? [];
              const s = i ? b : a;
              const live = current === id + mode;
              return (
                <div key={mode} className={"series " + mode}>
                  <b>{i ? "本地代理" : "直接连接"}</b>
                  <div>
                    <div className={"track " + (live ? "running" : "")}>
                      <div style={{ width: `${((s.ms ?? 0) / max) * 100}%` }} />
                    </div>
                    <small>
                      {live
                        ? `第 ${data.length + 1} 轮 · 正在请求…`
                        : !data.length
                          ? "等待测试"
                          : data
                              .map((x) =>
                                typeof x === "string" ? x : seconds(x.ms),
                              )
                              .join("  /  ")}
                    </small>
                  </div>
                  <div className="rate">
                    {s.ms ? seconds(s.ms) : "—"}
                    <small>
                      {pair ? `${s.success}/${pair.rounds} 成功` : "总耗时"}
                    </small>
                  </div>
                </div>
              );
            })}
            {pair && (
              <div className="record">
                {pair.stamp} · :{pair.port} · {pair.rounds} 轮 ·{" "}
                {checked
                  ? a.verified && b.verified && a.success && b.success
                    ? "两组均核对首跳"
                    : "未完成首跳核对"
                  : "按参数分组，未核对首跳"}
                {!testing && (
                  <button className="plain" onClick={() => settings(tool)}>
                    查看代理规则
                    <ArrowRight />
                  </button>
                )}
              </div>
            )}
            {pair && (
              <details>
                <summary>每轮详情</summary>
                {(["direct", "proxy"] as const).flatMap((mode) =>
                  pair[mode].map((x, i) => (
                    <p key={mode + i}>
                      {i + 1} · {mode === "proxy" ? "代理" : "直连"} ·{" "}
                      {typeof x === "string"
                        ? x
                        : `${seconds(x.ms)} · ${x.commit.length > 44 ? x.commit.slice(0, -52) + "…" : x.commit} ${x.bytes ? ` · ${(x.bytes / 1048576).toFixed(2)} MiB · ${(((x.bytes / 1048576) * 1000) / x.ms).toFixed(2)} MiB/s` : ""}`}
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
        条形越短越快。每轮交替顺序，单次上限 120
        秒。仅比较同一目标的完整样本，失败不计入中位数。首跳不代表 Clash 出站。
      </p>
      {Object.keys(results).length > 0 && !testing && (
        <button className="plain clear" onClick={() => update({})}>
          <Trash2 />
          清空本次记录
        </button>
      )}
    </>
  );
}
