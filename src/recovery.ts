import type { WriteScope } from "./api";
export type Point =
  | { state: "blocked" }
  | {
      state: "offer" | "ready" | "changed" | "saved";
      label: string;
      from: string;
      to: string | null;
      scope: WriteScope;
    };
export type RecoveryAction = "keep" | "restore" | "forget";
export function actions(state: Point["state"]): RecoveryAction[] {
  switch (state) {
    case "offer":
      return ["keep"];
    case "ready":
      return ["restore", "forget"];
    case "saved":
    case "changed":
      return ["forget"];
    default:
      return [];
  }
}
export const completed = {
  keep: "恢复点已保存",
  restore: "已恢复原设置，文件回读一致。",
  forget: "恢复点已删除，工具设置未改变。",
} as const;
