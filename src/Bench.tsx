import React, { useRef, useState } from "react";
import { api, validPort, type Sample } from "./api";
import { Github, Gitlab, Play, Square, Clock3 } from "lucide-react";
const repos = [
  ["github", "GitHub", "cli / cli", Github],
  ["gitlab", "GitLab", "gitlab-org / gitlab-runner", Gitlab],
] as const;
const speed = (s: Sample) => (s.bytes * 1000) / 1048576 / s.ms;
export function Bench({
  port,
  setPort,
  testing,
  busy,
}: {
  port: string;
  setPort: (p: string) => void;
  testing: boolean;
  busy: (b: boolean) => void;
}) {
  const [target, choose] = useState("all");
  const [result, update] = useState<Record<string, Sample | string>>({});
  const cancel = useRef(false);
  const [current, set] = useState("");
  const [stamp, time] = useState("");
  async function run() {
    cancel.current = false;
    busy(true);
    update({});
    time(new Date().toLocaleTimeString());
    try {
      for (const [id] of repos) {
        if (target !== "all" && id !== target) continue;
        for (const p of [null, Number(port)]) {
          if (cancel.current) return;
          const k = id + (p ? "proxy" : "direct");
          set(k);
          try {
            const s = await api.run(id, p);
            update((r) => ({ ...r, [k]: s }));
          } catch (e) {
            update((r) => ({ ...r, [k]: String(e) }));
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
      <div className="controls">
        <select
          value={target}
          aria-label="测速目标"
          onChange={(e) => choose(e.target.value)}
          disabled={testing}
        >
          <option value="all">全部仓库</option>
          <option value="github">仅 GitHub</option>
          <option value="gitlab">仅 GitLab</option>
        </select>
        <div className="address">
          <span>127.0.0.1 :</span>
          <input
            aria-label="测速代理端口"
            value={port}
            placeholder="端口"
            maxLength={5}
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
        串行浅克隆公开仓库，单次超时 90
        秒。测试会产生下载流量，结束后清理临时文件。
      </p>
      {repos
        .filter(([id]) => target === "all" || target === id)
        .map(([id, name, repo, Icon]) => {
          const samples = [result[id + "direct"], result[id + "proxy"]].filter(
            (v): v is Sample => !!v && typeof v !== "string",
          );
          const max = Math.max(0.00001, ...samples.map(speed));
          const same =
            samples.length === 2 &&
            samples[0].commit &&
            samples[0].commit === samples[1].commit &&
            samples.every((s) => s.verified);
          return (
            <section className="sample" key={id}>
              <h2>
                <Icon />
                {name}
                <small>{repo}</small>
                {same && (
                  <strong>
                    {samples[0].ms === samples[1].ms
                      ? "耗时相同"
                      : (samples[0].ms < samples[1].ms ? "直连" : "代理") +
                        "耗时更短"}
                  </strong>
                )}
              </h2>
              {["direct", "proxy"].map((mode, i) => {
                const k = id + mode;
                const x = result[k];
                const s = typeof x === "string" ? null : x;
                const active = current === k;
                return (
                  <div key={k} className={"series " + mode}>
                    <b>{i ? "本地代理" : "直接连接"}</b>
                    <div>
                      <div className={"track " + (active ? "running" : "")}>
                        <div
                          style={{
                            width: s ? `${(speed(s) / max) * 100}%` : "0",
                          }}
                        />
                      </div>
                      <small>
                        {s
                          ? `${(s.bytes / 1048576).toFixed(2)} MiB · ${s.commit} · ${s.verified ? "首跳已核对" : "首跳未确认"}${s.port ? " :" + s.port : ""}`
                          : active
                            ? "正在克隆…"
                            : x
                              ? String(x)
                              : "等待测试"}
                      </small>
                    </div>
                    <div className="rate">
                      {s ? `${speed(s).toFixed(2)} MiB/s` : "—"}
                      <small>{s ? `${(s.ms / 1000).toFixed(2)} s` : ""}</small>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      <p className="help">
        <Clock3 />
        {stamp && `${stamp} · `}有效速率 = pack 大小 ÷
        克隆总时长。只比较同一仓库；核对首跳不代表 Clash 最终走了代理节点。
      </p>
    </>
  );
}
