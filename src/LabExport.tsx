import { useState } from "react";
import { Download } from "lucide-react";
import { api } from "./api";
import { useText } from "./Language";
import type { reportData } from "./labReport";
export function LabExport({
  report,
}: {
  report: NonNullable<ReturnType<typeof reportData>>;
}) {
  const t = useText();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  async function save() {
    setSaving(true);
    setStatus("");
    try {
      const n = await api.exportReport(report);
      if (n !== null && Number.isInteger(n) && n > 0 && n <= 99)
        setStatus(
          t("已导出 {name}", {
            name: n === 1 ? "FuckTUN-lab.svg" : `FuckTUN-lab-${n}.svg`,
          }),
        );
    } catch {
      setStatus(t("导出失败，请选择可写的本地文件夹。"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="labTitle">
      <button className="plain" disabled={saving} onClick={save}>
        <Download />
        {t("导出脱敏图表")}
      </button>
      <small role="status">
        {status ||
          t("选择本地文件夹保存 SVG，仅含任务、参数组、成功次数与完整组耗时。")}
      </small>
    </div>
  );
}
