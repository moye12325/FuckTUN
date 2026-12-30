import { useState } from "react";
import { api, type Preview, type Snapshot } from "./api";
import { Dialog } from "./Dialog";
import { useText } from "./Language";
import { editorFailure, type Message } from "./i18n";

export function DirectRoutes({
  data,
  busy,
  draft,
  done,
}: {
  data: Snapshot;
  busy: boolean;
  draft: (action: "import" | "discard") => void;
  done: (report: { matched: boolean; message: Message }) => void;
}) {
  const t = useText();
  const book = data.direct;
  const [line, select] = useState("");
  const [target, choose] = useState("");
  const [pending, setPending] = useState(false);
  const [error, fail] = useState<Message>();
  const [view, setView] = useState<{ key: string; diff: Preview }>();
  const managed = data.shells.filter(
    (s) => s.editable && s.status.managed && s.id !== "cmd",
  );
  const locked = busy || pending;
  async function preview(key: string, id: string | null) {
    if (locked) return;
    setPending(true);
    fail(undefined);
    try {
      setView({ key, diff: await api.previewDirect(data, key, id) });
    } catch (e) {
      fail(editorFailure(e, false));
    } finally {
      setPending(false);
    }
  }
  async function write() {
    if (!view || locked) return;
    setPending(true);
    try {
      const matched = await api.apply(data.rev, view.diff.token);
      done({
        matched,
        message: !matched
          ? "已执行写入，但文件回读未确认。请检查外部修改后再操作。"
          : view.key === "save" || view.key === "clear"
            ? "清单已更新并回读确认，工具配置未变。"
            : "已写入，文件回读一致。请在对应工具中核对生效范围。",
      });
    } catch (e) {
      fail(editorFailure(e, true));
    } finally {
      setPending(false);
      setView(undefined);
    }
  }
  const storage = view?.key === "save" || view?.key === "clear";
  const label = view?.key === "save" ? t("保存直连清单") : t("清空本地清单");
  return (
    <details className="direct-routes" open={book.count > 0 || book.blocked}>
      <summary>
        {t("自定义直连清单")} ·{" "}
        {book.blocked
          ? t("需手动核对")
          : t(book.imported ? "临时导入 {count} 项" : "本机保存 {count} 项", {
              count: book.count,
            })}
      </summary>
      {book.blocked ? (
        <>
          <p role="alert">
            {t("本地清单不可安全读取，请核对用户目录中的 .fucktun-direct-v1。")}
          </p>
          {book.imported && (
            <button disabled={locked} onClick={() => draft("discard")}>
              {t("放弃导入")}
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            {t(
              "导入本地 UTF-8 文本，每行一个自定义域名，最多 64 行。仅显示行号；导入不会保存或修改工具。",
            )}
          </p>
          <div className="direct-controls">
            {book.imported ? (
              <>
                <button disabled={locked} onClick={() => draft("discard")}>
                  {t("放弃导入")}
                </button>
                <button disabled={locked} onClick={() => preview("save", null)}>
                  {t("保存直连清单")}
                </button>
              </>
            ) : (
              <>
                <button disabled={locked} onClick={() => draft("import")}>
                  {t("导入 .txt")}
                </button>
                {book.saved > 0 && (
                  <button
                    disabled={locked}
                    onClick={() => preview("clear", null)}
                  >
                    {t("清空本地清单")}
                  </button>
                )}
              </>
            )}
          </div>
          {book.count > 0 && (
            <>
              <p>
                {t(
                  "对照清单原始行号选择域名。每次只改一个目标；Shell 需要先在首页托管。",
                )}
              </p>
              <div className="direct-controls">
                <select
                  aria-label={t("清单行号")}
                  disabled={locked}
                  value={line}
                  onChange={(e) => {
                    select(e.target.value);
                    fail(undefined);
                  }}
                >
                  <option value="" disabled>
                    {t("清单行号")}
                  </option>
                  {Array.from({ length: book.count }, (_, i) => (
                    <option value={i + 1} key={i}>
                      #{i + 1}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t("选择写入目标")}
                  disabled={locked}
                  value={target}
                  onChange={(e) => {
                    choose(e.target.value);
                    fail(undefined);
                  }}
                >
                  <option value="" disabled>
                    {t("选择写入目标")}
                  </option>
                  <option value="git" disabled={!!data.git.error}>
                    Git HTTPS
                  </option>
                  {managed.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name} · NO_PROXY
                    </option>
                  ))}
                </select>
                <button
                  className="primary"
                  disabled={locked || !line || !target}
                  onClick={() => preview(target, line)}
                >
                  {t("预览直连规则")}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {error && (
        <p className="warn" role="alert">
          {t(error)}
        </p>
      )}
      {view && (
        <Dialog
          close={() => {
            if (!pending) setView(undefined);
          }}
        >
          <h2>{storage ? label : t("预览直连规则")}</h2>
          <code>{view.diff.file}</code>
          <p>
            {view.key === "save"
              ? t("在用户目录明文保存域名，并替换原清单。不会修改 Git 或终端。")
              : view.key === "clear"
                ? t(
                    "清空本机保存的域名，不移除已写入的规则。本次运行内可以撤销。",
                  )
                : view.key === "git"
                  ? t(
                      "仅添加第 {line} 行的 Git HTTPS 空代理项。已有同域规则不会被覆盖。",
                      { line },
                    )
                  : t(
                      "仅向此终端追加第 {line} 行，保留端口及已有例外。部分工具也会绕过子域名。",
                      { line },
                    )}
          </p>
          <pre className="diff">
            {storage
              ? t("清单：{from} → {to} 项", {
                  from: view.diff.from!,
                  to: view.diff.to!,
                })
              : view.key === "git"
                ? `Git HTTPS · #${line} → ${t("禁用 Git 代理（空值）")}`
                : `${view.diff.from} → ${view.diff.to}`}
          </pre>
          <footer>
            <button disabled={pending} onClick={() => setView(undefined)}>
              {t("取消")}
            </button>
            <button className="primary" disabled={locked} onClick={write}>
              {t("确认写入")}
            </button>
          </footer>
        </Dialog>
      )}
    </details>
  );
}
