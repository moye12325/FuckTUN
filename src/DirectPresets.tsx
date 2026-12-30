import { useText } from "./Language";
import { DIRECT_PRESETS } from "./terminalHub";

export function DirectPresets({
  selected,
  onChange,
}: {
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useText();
  return (
    <div className="ft-noproxy" role="group" aria-label={t("追加直连例外")}>
      <span>{t("追加直连例外")}</span>
      {Object.entries(DIRECT_PRESETS).map(([id, host]) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={selected.includes(id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...selected, id] : selected.filter((v) => v !== id))
            }
          />
          {host}
        </label>
      ))}
      <small>{t("保留本机回环和已有例外。不勾选不会删除旧项。")}</small>
    </div>
  );
}
