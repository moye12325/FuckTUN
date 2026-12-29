import { useText } from "./Language";
import type { npmInsight } from "./project";
const messages = {
  unknown: "信息不足，请核对源、代理和环境变量。",
  checkExclusion: "有排除声明，请核对是否覆盖实际下载域名。",
  noProxy: "未见代理声明，不等于网络直连。",
  proxy: "有代理声明，实际路径未确认。",
  mirrorProxy: "镜像与代理并存，可能绕行。先比较同一源，再考虑排除。",
} as const;
export function NpmSummary({
  insight,
}: {
  insight: ReturnType<typeof npmInsight>;
}) {
  const t = useText();
  return (
    <p className={insight === "mirrorProxy" ? "warn" : "muted"}>
      {t(messages[insight])}
    </p>
  );
}
