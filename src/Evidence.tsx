import { useText } from "./Language";
import { useId } from "react";
import { FileSearch, GitBranch, Package } from "lucide-react";
import { evidencePanel, type EvidenceProps } from "./evidence.ts";
import "./evidence.css";

const readback = {
  idle: "未复核",
  busy: "复核中…",
  match: "读回一致",
  mismatch: "读回不一致",
  unknown: "结果未知",
  blocked: "已阻止",
} as const;

export function Evidence({
  rows,
  check,
  verify,
  busy,
  disabled,
}: EvidenceProps) {
  const t = useText();
  const scope = useId();
  const { cards, canVerify } = evidencePanel({ rows, check, busy, disabled });
  return (
    <div className="evidence" role="region" aria-label={t("配置检查")}>
      <div className="band">
        <div>
          <h2>
            <FileSearch aria-hidden="true" />
            {t("配置检查")}
          </h2>
          <p className="evidencePath">
            <span>{t("实际请求首跳：未知")}</span>
            <span>{t("Clash 出站：未知")}</span>
          </p>
        </div>
        <button
          type="button"
          className="primary"
          aria-describedby={scope}
          disabled={!canVerify}
          onClick={() => verify()}
        >
          {t("工具复核")}
        </button>
      </div>
      <div className="evidenceScope" id={scope}>
        <p>
          {t(
            "仅点击“工具复核”后，才会使用 Git 2.55.0.windows.3 / Node 22.22.3 / npm 10.9.8 在离线隔离环境中重建白名单子集。",
          )}
        </p>
        <p>
          {t(
            "精确读回固定配置不代表完整真实配置已生效。复核会在 EXE 同目录创建临时文件，仅限可信安装和 C 盘可写目录。",
          )}
        </p>
      </div>
      <div className="evidenceGrid" aria-busy={busy}>
        {cards.map(({ title, declaration, status, conflict, next }) => {
          const Icon = title === "npm" ? Package : GitBranch;
          return (
            <article key={title} aria-label={title} className="hubItem">
              <h3>
                <Icon aria-hidden="true" />
                {title}
              </h3>
              <dl>
                <div>
                  <dt>{t("文件声明")}</dt>
                  <dd>{declaration}</dd>
                </div>
                <div>
                  <dt>{t("工具子集回放")}</dt>
                  <dd role="status" data-result={status}>
                    {t(readback[status])}
                  </dd>
                </div>
              </dl>
              <p>
                <b>{t("冲突提示")}</b>
                {conflict}
              </p>
              <p>
                <b>{t("下一步")}</b>
                {next}
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
