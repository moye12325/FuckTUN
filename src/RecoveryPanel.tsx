import { useState } from "react";
import { actions, type Point, type RecoveryAction } from "./recovery";
import { ScopeReview } from "./ScopeReview";
import { Dialog } from "./Dialog";
import { useText } from "./Language";
const prompts = {
  keep: "退出后保留恢复点",
  restore: "预览恢复",
  forget: "删除恢复点",
} as const;
const confirm = {
  keep: "确认保留",
  restore: "确认恢复",
  forget: "确认删除恢复点",
} as const;
const hints = {
  offer: "可为这一次修改单独保留恢复点，默认不保存。",
  saved: "恢复点已保留。本次运行请按顺序撤销。",
  ready: "可恢复上次保留的设置。文件若被改过，将拒绝恢复。",
  changed: "文件已变化，无法使用这个恢复点。删除恢复点不会改变工具设置。",
} as const;
export function Recovery({
  point,
  rev,
  busy,
  run,
}: {
  point?: Point | null;
  rev: number;
  busy: boolean;
  run: (action: RecoveryAction) => void;
}) {
  const t = useText();
  const [action, select] = useState<RecoveryAction>();
  const [approval, approve] = useState<number>();
  const close = () => {
    select(undefined);
    approve(undefined);
  };
  if (!point) return null;
  if (point.state === "blocked")
    return <p className="warn">{t("无法安全读取恢复点，未改动文件。")}</p>;
  const display = (s: string | null) =>
    s === null ? t("未单独设置") : s === "" ? t("不使用代理") : s;
  return (
    <section className="ft-box">
      <h2>
        {t("跨会话恢复")} · {point.label}
      </h2>
      <p>{t(hints[point.state])}</p>
      <div className="direct-controls">
        {actions(point.state).map((a) => (
          <button key={a} disabled={busy} onClick={() => select(a)}>
            {t(prompts[a])}
          </button>
        ))}
      </div>
      {action && (
        <Dialog close={close}>
          <h2>{t(prompts[action])}</h2>
          <p>{point.label}</p>
          {action === "forget" ? (
            <p>{t("只删除本机恢复点，不会撤销工具设置。")}</p>
          ) : (
            <>
              <pre className="diff">
                {display(point.from)} → <strong>{display(point.to)}</strong>
              </pre>
              {action === "keep" ? (
                <p>
                  {t(
                    "只保留这一项的还原数据和校验信息，由 Windows 用户加密保护。下次打开后到「变更记录」恢复或删除。",
                  )}
                </p>
              ) : (
                <>
                  <p>{t("恢复将替换这项用户配置，成功后清除恢复点。")}</p>
                  <ScopeReview
                    diff={{ scope: point.scope, token: rev }}
                    approved={approval}
                    approve={approve}
                  />
                </>
              )}
            </>
          )}
          <footer>
            <button onClick={close}>{t("取消")}</button>
            <button
              className="primary"
              disabled={busy || (action === "restore" && approval !== rev)}
              onClick={() => {
                close();
                run(action);
              }}
            >
              {t(confirm[action])}
            </button>
          </footer>
        </Dialog>
      )}
    </section>
  );
}
