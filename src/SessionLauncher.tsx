import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { api } from "./api";
import { useText } from "./Language";
import type { Message } from "./i18n";
import { Dialog } from "./Dialog";
import {
  launchTargets,
  sessionRequest,
  type SessionRequest,
  type Target,
} from "./sessionLaunch";

export function SessionLauncher({
  port,
  presets,
  launchers,
  busy,
}: {
  port: string;
  presets: readonly string[];
  launchers: readonly string[];
  busy: boolean;
}) {
  const t = useText();
  const options = (Object.keys(launchTargets) as Target[]).filter((id) =>
    launchers.includes(id),
  );
  const [target, setTarget] = useState<string>(options[0] ?? "");
  const [scope, review] = useState<SessionRequest>();
  const [pending, setPending] = useState(false);
  const [conflict, confirm] = useState<SessionRequest>();
  const [message, notify] = useState<Message>();
  const next = sessionRequest(target, options, port, presets, conflict);
  async function start(intent: SessionRequest) {
    if (pending || busy) return;
    review(undefined);
    setPending(true);
    notify(undefined);
    confirm(undefined);
    try {
      const opened = await api.terminal({ ...intent, wholeWindow: true });
      if (opened) notify("已发出启动请求。可用 fucktun.exe doctor 核对环境。");
    } catch (error) {
      if (error === "conflict" && !intent.replace) confirm(intent);
      else notify("无法启动，请检查端口或刷新工具列表。");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="ft-launch">
      <div className="controls">
        <select
          aria-label={t("启动目标")}
          value={target}
          disabled={busy || pending || !options.length}
          onChange={(e) => {
            setTarget(e.target.value);
            notify(undefined);
          }}
        >
          {!options.includes(target as Target) && (
            <option value="">{t("选择可用终端")}</option>
          )}
          {options.map((id) => (
            <option key={id} value={id}>
              {launchTargets[id].name}
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={busy || pending || !next}
          onClick={() => next && review(next)}
        >
          {t("打开代理终端")}
          <ArrowUpRight />
        </button>
      </div>
      <small>{t("仅本次窗口和子进程生效，不写配置。")}</small>
      {message && <p role="status">{t(message)}</p>}
      {scope &&
        next &&
        scope.target === next.target &&
        scope.request === next.request && (
          <Dialog close={() => review(undefined)}>
            <h2>{t("授权整个临时窗口")}</h2>
            <p>
              {launchTargets[scope.target].name} · 127.0.0.1:{port}
            </p>
            <p>
              {t(
                "所有子进程都可能继承代理，包括浏览器、项目脚本和 Agent 的模型请求。仅在此窗口运行目标命令。",
              )}
            </p>
            <div className="controls">
              <button onClick={() => review(undefined)}>{t("取消")}</button>
              <button
                className="primary"
                disabled={busy || pending}
                onClick={() => start(scope)}
              >
                {t("同意整窗范围并继续")}
              </button>
            </div>
          </Dialog>
        )}
      {next?.replace && (
        <Dialog close={() => confirm(undefined)}>
          <h2>{t("已有代理或全局直连例外")}</h2>
          <p>
            {t(
              "仅替换新窗口的代理变量。原有 NO_PROXY 会保留，若含 *，部分工具仍可能全部直连。",
            )}
          </p>
          <div className="controls">
            <button onClick={() => confirm(undefined)}>{t("取消")}</button>
            <button
              className="primary"
              disabled={busy || pending}
              onClick={() => start(next)}
            >
              {t("仅本次替换")}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
