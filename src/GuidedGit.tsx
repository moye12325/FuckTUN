import { useState } from "react";
import {
  ArrowRight,
  ShieldCheck,
  CircleAlert,
  CircleCheck,
  Undo2,
} from "lucide-react";
import { validPort, type Snapshot } from "./api";
import {
  gitSetting,
  receiptNext,
  receiptStatus,
  type Receipt,
} from "./guidance";
import { evidencePanel } from "./evidence";
import { describe, Target } from "./Overview";
import { useText } from "./Language";

type Props = {
  initialPort: string;
  data: Snapshot;
  busy: boolean;
  checking: boolean;
  receipt?: Receipt;
  check?: { rev: number; values: string[] };
  preview: (value: string) => void;
  verify: () => void;
  undo: () => void;
  nav: (page: "home" | "project" | "audit" | "rules") => void;
};
export function GuidedGit({
  initialPort,
  data,
  busy,
  checking,
  receipt,
  check,
  preview,
  verify,
  undo,
  nav,
}: Props) {
  const t = useText();
  const [choice, select] = useState<"proxy" | "direct">();
  const [port, change] = useState(initialPort);
  const current = gitSetting(data, "github.com");
  const lab = gitSetting(data, "gitlab.com");
  const git = evidencePanel({
    rows: data.evidence,
    check: null,
    busy: false,
    disabled: false,
  }).cards[0];
  const valid = validPort(port);
  const value = choice === "direct" ? "" : `http://127.0.0.1:${Number(port)}`;
  const same =
    choice === "direct"
      ? current.kind === "direct"
      : choice === "proxy" &&
        current.kind === "loopback" &&
        current.value === value;
  const blocked = current.kind === "unknown" || !git.replay;
  if (receipt) {
    const status = receiptStatus(receipt, check, data.rev);
    const next = receiptNext(receipt, status, data.info);
    const labels = {
      match: "隔离复核一致",
      idle: "等待手动复核",
      blocked: "复核受阻",
      mismatch: "复核不一致",
      unknown: "无法确认",
      stale: "结果已过期",
    } as const;
    return (
      <section className="ft-guide">
        <div className="band">
          <div>
            <h2>
              {receipt.saved && status !== "stale" ? (
                <>
                  <CircleCheck />
                  {t("设置已保存")}
                </>
              ) : (
                <span className="warn">
                  <CircleAlert />
                  {t("保存结果待核对")}
                </span>
              )}
            </h2>
            <p>
              GitHub HTTPS · {describe(t, current)}　/　GitLab ·{" "}
              {describe(t, lab)}
            </p>
          </div>
        </div>
        <section className="ft-list ft-report" aria-live="polite">
          <div>
            <b>{t("下一步")}</b>
            <div>
              <strong className={next === "retry" ? "" : "warn"}>
                {next === "retry"
                  ? t("回到原来的终端或 Agent，重试刚才的 Git 命令。")
                  : next === "port"
                    ? t("先核对 Clash 的端口，并确认代理已启动。")
                    : t("先检查设置是否被覆盖，不要重复写入。")}
              </strong>
              <p>{t("这里只检查设置，未测试连接或下载速度。")}</p>
            </div>
            {next !== "retry" && git.replay && receipt.saved && (
              <button onClick={() => nav("audit")}>{t("配置检查")}</button>
            )}
          </div>
          <div>
            <b>Git HTTPS</b>
            <div>
              <span
                className={
                  status === "match" ? "green" : status === "idle" ? "" : "warn"
                }
              >
                {!git.replay
                  ? t("复核受阻")
                  : checking
                    ? t("正在复核…")
                    : t(labels[status])}
              </span>
              <p>{t("在隔离副本中复核 Git 和 npm 支持项，不访问远程。")}</p>
              <details>
                <summary>{t("复核条件与限制")}</summary>
                <p>
                  {t(
                    "手动复核时使用 Git 2.55.0.windows.3 / Node 22.22.3 / npm 10.9.8 在离线隔离环境中重建白名单子集。",
                  )}
                </p>
                <p>
                  {t(
                    "精确读回固定配置不代表完整真实配置已生效。复核会在 EXE 同目录创建临时文件，仅限可信安装和 C 盘可写目录。",
                  )}
                </p>
              </details>
              {(!git.replay || !["idle", "match"].includes(status)) && (
                <p className="warn">
                  {t(
                    "复核未通过，请重新扫描并在配置检查中核对工具版本与覆盖项。",
                  )}
                </p>
              )}
            </div>
            {git.replay && receipt.saved ? (
              <button disabled={busy} onClick={verify}>
                {t("复核 Git 设置")}
              </button>
            ) : (
              <button onClick={() => nav("audit")}>{t("配置检查")}</button>
            )}
          </div>
          <div>
            <b>{t("实际路径未确认")}</b>
            <span>
              {t(
                "项目设置可能不同。要确认是否使用代理，请查看 Clash 连接记录。",
              )}
            </span>
            <button onClick={() => nav("project")}>{t("检查项目覆盖")}</button>
          </div>
        </section>
        <div className="ft-line ft-foot">
          <p>{t("退出前可撤销。可在「变更记录」查看恢复选项。")}</p>
          {receipt.canUndo && (
            <button disabled={busy} onClick={undo}>
              <Undo2 />
              {t("撤销本次修改")}
            </button>
          )}
          {next === "retry" && (
            <button onClick={() => nav("audit")}>{t("只查站点响应")}</button>
          )}
          <button className="primary" onClick={() => nav("home")}>
            {t("返回首页")}
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="ft-guide">
      <h2>{t("如何连接 GitHub？")}</h2>
      <p>
        {t("只调整用户级 .gitconfig。项目、环境变量和命令行仍可能覆盖它。")}
      </p>
      <section className="ft-box">
        <div className="ft-line">
          <Target name="GitHub" detail="github.com" />
          <small>
            {t("当前设置")} · {describe(t, current)}
          </small>
        </div>
        <div className="ft-choices">
          <button
            disabled={blocked}
            aria-pressed={choice === "direct"}
            onClick={() => select("direct")}
          >
            {t("禁用此站代理")}
          </button>
          <button
            disabled={blocked}
            aria-pressed={choice === "proxy"}
            onClick={() => select("proxy")}
          >
            {t("使用本地代理")}
          </button>
        </div>
        {choice === "proxy" && (
          <div className="ft-port">
            <label>
              http://127.0.0.1:
              <input
                aria-label={t("HTTP 代理端口 · 127.0.0.1")}
                value={port}
                inputMode="numeric"
                onChange={(e) => change(e.target.value)}
                maxLength={5}
              />
            </label>
            <small className={valid ? "" : "warn"}>
              {!valid
                ? t("端口必须在 1 到 65535 之间")
                : data.info.online && Number(port) === data.info.port
                  ? t("端口可连接，尚未测试 GitHub")
                  : t("端口可用性未确认，请核对代理设置。")}
            </small>
          </div>
        )}
        <p className={blocked ? "warn" : ""}>
          {blocked
            ? t("配置受保护或可能被覆盖，请先查看配置检查。")
            : same
              ? t("与当前规则相同，无需写入。")
              : choice === "direct"
                ? t("写入空值，不删除规则，也不保证网络直连。")
                : t(
                    "只影响 Git 通过 HTTPS 访问 github.com，不修改 SSH、浏览器或系统代理。",
                  )}
        </p>
      </section>
      <section className="ft-box ft-line">
        <Target name="GitLab" detail="gitlab.com" />
        <span>{describe(t, lab)}</span>
        <small>{t("保持不变")}</small>
      </section>
      <button
        className="plain"
        onClick={() => nav(blocked ? "audit" : "rules")}
      >
        {blocked ? t("配置检查") : t("高级设置与配置来源")}
        <ArrowRight />
      </button>
      <div className="ft-line ft-foot">
        <p>
          <ShieldCheck />
          {t("确认应用之前不会写入。")}
        </p>
        <button onClick={() => nav("home")}>{t("取消")}</button>
        <button
          className="primary"
          disabled={
            blocked || busy || !choice || same || (choice === "proxy" && !valid)
          }
          onClick={() => preview(value)}
        >
          {t("预览修改")}
          <ArrowRight />
        </button>
      </div>
    </section>
  );
}
