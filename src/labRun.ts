import type { api } from "./api";
import { checkedSample, type Attempt } from "./stats.ts";

export type Pair = Record<"direct" | "proxy", Attempt[]>;
export type Step = { id: string; key: string; mode: keyof Pair; round: number };
export type Outcome = "complete" | "cancelled" | "unavailable";

// Preview, progress, execution and history must all count the same attempts.
export function labPlan(
  cases: readonly { id: string; key: string }[],
  rounds: number,
) {
  if (rounds !== 1 && rounds !== 3) return [];
  const row = cases.flatMap(({ id, key }) =>
    (["direct", "proxy"] as const).map((mode) => ({ id, key, mode })),
  );
  return Array.from({ length: rounds }, (_, i) =>
    (i % 2 ? [...row].reverse() : row).map((step) => ({
      ...step,
      round: i + 1,
    })),
  ).flat();
}

export function batchProgress(pairs: Pair[]) {
  const samples = pairs
    .flatMap((p) => [...p.direct, ...p.proxy])
    .filter((x) => x !== "已取消");
  const failed = samples.filter((x) => typeof x === "string").length;
  return { done: samples.length, success: samples.length - failed, failed };
}

const safe = [
  "已取消",
  "样本与预设或参数组不一致",
  "测速超时",
  "域名解析失败",
  "TLS 连接失败",
  "连接失败，请检查网络或端口",
  "服务器拒绝访问",
  "请求失败，请检查工具版本和网络",
  "实验仅验证 Node 22.22.3 / npm 10.9.8，其他版本暂不运行",
  "已阻止非预设请求或子进程",
  "未在 PATH 找到 Node.js / npm",
  "无法启动 Git，请检查 PATH",
  "未在 PATH 找到 Python / pip",
  "未在 PATH 找到 Windows curl",
  "无法确认远端 HEAD",
  "未生成可测量的 pack",
] as const;
export function labError(value: unknown) {
  const reason =
    typeof value === "string"
      ? value.replace(/^(准备阶段|升级阶段)：/, "")
      : "";
  return safe.find((item) => item === reason) ?? "测速失败";
}

export async function runPlan(
  plan: Step[],
  port: number,
  runner: Pick<typeof api, "ticket" | "run">,
  stopped: () => boolean,
  started: (step: Step) => void,
  record: (step: Step, result: Attempt) => void,
): Promise<Outcome> {
  if (!plan.length || !Number.isInteger(port) || port < 1 || port > 65535)
    return "unavailable";
  let ticket: number;
  try {
    ticket = await runner.ticket();
  } catch {
    return stopped() ? "cancelled" : "unavailable";
  }
  for (const step of plan) {
    if (stopped()) return "cancelled";
    started(step);
    const expected = step.mode === "proxy" ? port : null;
    let result: Attempt;
    try {
      result = checkedSample(
        step.id,
        expected,
        await runner.run(step.id, expected, ticket),
      );
    } catch (error) {
      result = labError(error);
    }
    if (stopped() || result === "已取消") return "cancelled";
    record(step, result);
  }
  return "complete";
}
