import type { Preview, WriteScope } from "./api";
import { useText } from "./Language";
import type { Message } from "./i18n";

const npm =
  "用户级 .npmrc 跨项目共享。npm、pnpm、Bun、Yarn 等可能读取；安装脚本也可能看到配置。";
const notes: Record<WriteScope["kind"], Message> = {
  git_https:
    "Git HTTPS 主机规则跨项目生效，包括 IDE 和 Agent 调用的 Git。不配置 SSH 或 gh。",
  npm_proxy: npm,
  npm_registry: npm,
  npm_bypass: npm,
  pip: "用户级 pip.ini 跨项目生效，包括 IDE 和脚本调用的 pip。",
  conda: "用户级 .condarc 可能由 Conda、Mamba 和 Micromamba 跨环境共享。",
  uv: "用户级 uv 默认索引跨项目生效，不改 pip.ini。",
  cargo: "用户级 Cargo 代理影响使用此配置的所有项目。",
  yarn: "用户级 Yarn 代理影响使用此配置的所有项目。",
  legacy_removal:
    "移除会改变后续加载此文件的所有终端及子进程。撤销会恢复整窗设置。",
  local_list: "仅修改本机清单，不修改开发工具。",
};

export function ScopeReview({
  diff,
  approved,
  approve,
}: {
  diff: Pick<Preview, "token" | "scope">;
  approved?: number;
  approve: (token?: number) => void;
}) {
  const t = useText();
  const { kind, detected, overrides } = diff.scope;
  const checked = approved === diff.token;
  return (
    <div className="callout">
      <p>{t(notes[kind])}</p>
      {kind.startsWith("npm_") && (
        <p>
          {t(
            kind === "npm_proxy"
              ? "代理不是单个源专用，其他下载和发布也可能受影响。"
              : kind === "npm_registry"
                ? "改变默认源，不改代理设置。"
                : "排除域名可能覆盖子域，不限于这个源。",
          )}
        </p>
      )}
      {kind !== "local_list" && kind !== "legacy_removal" && (
        <p>{t("项目、环境或命令参数可能覆盖用户配置。")}</p>
      )}
      {!!detected.length && (
        <details>
          <summary>{t("查看可能读取设置的工具")}</summary>
          <p>
            {t("PATH 中的候选读者：")}
            {detected.join(", ")}
          </p>
        </details>
      )}
      {!!overrides.length && (
        <p className="warn">
          {t("发现环境声明：")}
          {overrides.join(", ")}
        </p>
      )}
      <button
        type="button"
        aria-pressed={checked}
        onClick={() => approve(checked ? undefined : diff.token)}
      >
        {checked ? t("已授权此范围") : t("授权以上范围")}
      </button>
    </div>
  );
}
