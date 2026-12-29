import { Activity, CheckCircle2, XCircle } from "lucide-react";
import type { ProbeRow } from "./api";
import { useText } from "./Language";
import { formatOutcome, probeVerdict, type ProbeVerdict } from "./terminalHub";

const verdictLabel: Record<
  ProbeVerdict,
  | "建议走代理"
  | "建议直连"
  | "代理更快"
  | "直连更快"
  | "两者相近"
  | "直连可达"
  | "暂不可达"
> = {
  proxy_only: "建议走代理",
  direct_only: "建议直连",
  proxy_faster: "代理更快",
  direct_faster: "直连更快",
  similar: "两者相近",
  direct_ok: "直连可达",
  both_failed: "暂不可达",
};

const targetLabel: Record<string, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  npmjs: "npm 官方源",
  npmmirror: "npmmirror 镜像",
  pypi: "PyPI 官方源",
  tuna: "清华 PyPI 镜像",
};

export function QuickProbe({
  rows,
  probing,
  error,
  hasPort,
  onRun,
}: {
  rows: ProbeRow[];
  probing: boolean;
  error: string;
  hasPort: boolean;
  onRun: () => void;
}) {
  const t = useText();
  return (
    <section className="ft-box ft-probe">
      <div className="ft-line">
        <div>
          <h2>
            <Activity />
            {t("快速连通性检测")}
          </h2>
          <p>
            {t(
              "仅发轻量 HEAD 请求对比直连与本地代理，几秒出结果，不下载软件包、不限工具版本。",
            )}
          </p>
        </div>
        <button className="primary" disabled={probing} onClick={onRun}>
          {probing ? t("检测中…") : t("3 秒测通断")}
        </button>
      </div>
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
      {rows.length > 0 && (
        <div className="ft-probe-grid">
          <div className="ft-probe-row ft-probe-head">
            <span>{t("目标站点")}</span>
            <span>{t("直连")}</span>
            <span>{hasPort ? t("本地代理") : t("本地代理（未填端口）")}</span>
            <span>{t("参考建议")}</span>
          </div>
          {rows.map((row) => {
            const verdict = probeVerdict(row);
            const tone =
              verdict === "proxy_only" || verdict === "proxy_faster"
                ? "green"
                : verdict === "direct_only" || verdict === "direct_faster"
                  ? "blue"
                  : verdict === "both_failed"
                    ? "warn"
                    : "muted";
            return (
              <div className="ft-probe-row" key={row.id}>
                <b>{targetLabel[row.id] ?? row.label}</b>
                <span className={row.direct.ok ? "green" : "warn"}>
                  {row.direct.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                  {formatOutcome(row.direct)}
                </span>
                <span
                  className={
                    !row.proxy ? "muted" : row.proxy.ok ? "green" : "warn"
                  }
                >
                  {row.proxy ? (
                    <>
                      {row.proxy.ok ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <XCircle size={14} />
                      )}
                      {formatOutcome(row.proxy)}
                    </>
                  ) : (
                    "—"
                  )}
                </span>
                <small className={tone}>{t(verdictLabel[verdict])}</small>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
