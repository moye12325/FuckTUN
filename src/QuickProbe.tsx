import { useState } from "react";
import { Activity } from "lucide-react";
import { api, validPort, type ProbeRow } from "./api";
import { useText } from "./Language";
import { formatOutcome, PROBE_TARGETS, probeSelection } from "./terminalHub";

export function QuickProbe({
  port,
  disabled,
  begin,
  end,
}: {
  port: string;
  disabled: boolean;
  begin: () => boolean;
  end: () => void;
}) {
  const t = useText();
  const [target, select] = useState<string>("github");
  const selection = probeSelection(target);
  const [rows, setRows] = useState<ProbeRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [running, setRunning] = useState(false);
  const labels: Record<(typeof PROBE_TARGETS)[number], string> = {
    github: "GitHub",
    gitlab: "GitLab",
    npmjs: t("npm 官方源"),
    npmmirror: t("npmmirror 镜像"),
    pypi: t("PyPI 官方源"),
    tuna: t("清华 PyPI 镜像"),
  };
  async function run() {
    if (
      !selection.length ||
      running ||
      disabled ||
      !validPort(port) ||
      !begin()
    )
      return;
    setRunning(true);
    setRows([]);
    setFailed(false);
    try {
      setRows(await api.quickProbe(selection, Number(port)));
    } catch {
      setFailed(true);
    } finally {
      end();
      setRunning(false);
    }
  }
  return (
    <section className="ft-box ft-probe">
      <div className="ft-line">
        <div>
          <h2>
            <Activity />
            {t("公共站点响应检查")}
          </h2>
          <p>
            {t(
              "点击后按两种方式分别向所选站点发一次 HEAD，单次最多 6 秒，不跟随重定向。不能据此判断克隆、安装速度或最终出口。",
            )}
          </p>
        </div>
        <select
          disabled={running || disabled}
          aria-label={t("目标站点")}
          value={target}
          onChange={(e) => {
            select(e.target.value);
            setRows([]);
            setFailed(false);
          }}
        >
          {PROBE_TARGETS.map((id) => (
            <option key={id} value={id}>
              {labels[id]}
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={disabled || !validPort(port)}
          onClick={run}
        >
          {running ? t("检测中…") : t("检查所选站点")}
        </button>
      </div>
      {!validPort(port) && <p>{t("请先在首页填写有效端口。")}</p>}
      {failed && (
        <p className="warn" role="alert">
          {t("连通性检测失败，请稍后重试。")}
        </p>
      )}
      <div className="ft-probe-grid" aria-live="polite">
        <div className="ft-probe-row ft-probe-head">
          <span>{t("目标站点")}</span>
          <span>{t("不指定代理")}</span>
          <span>
            {validPort(port)
              ? t("本地端口 :{port}", { port })
              : t("本地代理（未填端口）")}
          </span>
        </div>
        {selection.map((id) => {
          const row = rows.find((r) => r.id === id);
          return (
            <div className="ft-probe-row" key={id}>
              <b>{labels[id]}</b>
              {[row?.direct, row?.proxy].map((outcome, i) => (
                <span
                  key={i}
                  className={
                    !outcome || outcome.reason === "redirect"
                      ? "muted"
                      : outcome.ok
                        ? "green"
                        : "warn"
                  }
                >
                  {outcome ? formatOutcome(outcome, t) : "—"}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
