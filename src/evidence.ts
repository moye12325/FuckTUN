export type EvidenceRow = { declared: string; reason: string };

export type EvidenceProps = {
  rows: EvidenceRow[];
  check: string[] | null;
  verify: () => void;
  busy: boolean;
  disabled: boolean;
};

const git = new Map([
  ["inherit", "未声明，按继承处理"],
  ["empty", "空值，显式绕过代理"],
  ["proxy", "指定代理"],
  ["protected", "受保护，已隐藏"],
]);
const npm = new Map([
  ["official", "官方源"],
  ["mirror", "镜像源"],
  ["default", "默认官方源（推测）"],
  ["protected", "受保护，已隐藏"],
]);
const targets = [
  { title: "GitHub HTTPS", labels: git },
  { title: "GitLab HTTPS", labels: git },
  { title: "npm", labels: npm },
];

function guidance(reason: string, registry: boolean) {
  switch (reason) {
    case "clean":
      return {
        replay: true,
        conflict: "用户文件中未发现冲突。",
        next: registry
          ? "另查项目配置和作用域源。"
          : "另查仓库配置和命令行参数。",
      };
    case "global":
      return {
        replay: true,
        conflict: "继承 Git 全局代理设置。",
        next: "核对全局设置是否适用于本站。",
      };
    case "excluded":
      return {
        replay: true,
        conflict: "排除规则已覆盖源域名。",
        next: "无需重复添加，另查包下载地址。",
      };
    case "detour":
      return {
        replay: true,
        conflict: "镜像与代理同时配置，可能绕行。",
        next: "先对照两种路径，再决定是否添加排除规则。",
      };
    case "duplicate":
      return {
        conflict: "同一配置项重复出现。",
        next: "核对重复项和声明顺序。",
      };
    case "protected":
      return { conflict: "包含受保护的配置。", next: "仅在本机核对原始配置。" };
    case "override":
      return {
        conflict: "环境或其他配置层可能覆盖文件。",
        next: "在实际终端核对环境变量和配置来源。",
      };
    case "complex":
      return {
        conflict: "配置复杂，无法安全重建。",
        next: "手动核对文件格式和额外配置项。",
      };
    case "mixed":
      return {
        conflict: "不同的代理设置并存。",
        next: "核对 proxy 和 https-proxy 是否应当一致。",
      };
    default:
      return { conflict: "无法识别配置证据。", next: "重新扫描后再核对。" };
  }
}

function readback(
  check: string[] | null,
  index: number,
): "idle" | "match" | "mismatch" | "blocked" | "unknown" {
  if (check === null) return "idle";
  const value = check.length === targets.length ? check[index] : undefined;
  if (value === "match" || value === "mismatch" || value === "blocked")
    return value;
  return "unknown";
}

export function evidencePanel({
  rows,
  check,
  busy,
  disabled,
}: Omit<EvidenceProps, "verify">) {
  const cards = targets.map(({ title, labels }, index) => {
    // There are no target IDs. Never guess which position a missing row occupied.
    const row = rows.length === targets.length ? rows[index] : undefined;
    const declaration = row && labels.get(row.declared);
    let info = guidance(declaration ? row.reason : "", labels === npm);
    if (info.replay && row?.declared === "protected")
      info = guidance("protected", labels === npm);
    const replay = !!info.replay;
    const status: ReturnType<typeof readback> | "busy" = !replay
      ? "blocked"
      : busy
        ? "busy"
        : readback(check, index);
    let next = info.next;
    if (status === "mismatch")
      next = "读回与声明不一致，核对工具版本和配置项。";
    if (status === "unknown") next = "核对工具版本与目录权限后重试。";
    if (replay && status === "blocked")
      next = "复核受阻，请重新扫描并核对运行条件。";
    return {
      title,
      declaration: declaration ?? "未知",
      status,
      conflict: info.conflict,
      next,
      replay,
    };
  });
  return {
    cards,
    canVerify: !busy && !disabled && cards.some((card) => card.replay),
  };
}

export type WriteReport = { matched: boolean; message: string };
export async function refreshResult<T>(
  read: () => Promise<T>,
  report?: WriteReport,
) {
  try {
    const data = await read();
    return {
      data,
      message: report?.matched ? report.message : "",
      warning: report && !report.matched ? report.message : "",
    };
  } catch {
    return {
      data: undefined,
      message: "",
      warning:
        (report?.message ?? "") +
        "扫描失败，旧快照已停用。请在 Windows 桌面应用中重新扫描。",
    };
  }
}
