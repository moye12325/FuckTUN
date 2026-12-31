import { useLanguage, useText } from "./Language";
import { useId, useState, useSyncExternalStore } from "react";
import { ENVIRONMENTS, groupHistory } from "./history.ts";
import type { HistoryStore } from "./historyStore.ts";
import "./benchmarkHistory.css";

export function BenchmarkHistory({ store }: { store: HistoryStore }) {
  const t = useText();
  const title = useId();
  const policy = useId();
  const { status, enabled, environment, records } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const ready = status === "ready";
  const clock = status === "clock";
  const corrupt = status === "corrupt";
  const [filter, setFilter] = useState<number | null>(null);
  const groups = groupHistory(records, filter, useLanguage() === "en");

  async function change(action: Promise<boolean>) {
    setPending(true);
    setConflict(false);
    try {
      setConflict(!(await action));
    } finally {
      setPending(false);
    }
  }

  const message = {
    loading: t("正在读取本地历史…"),
    unavailable: t(
      "无法安全读写本地历史。请检查存储权限和多窗口锁支持，操作可能未保存。",
    ),
    corrupt: t("历史格式异常，已暂停读写。清空后将恢复为关闭状态。"),
    paused: t("关闭未保存，本窗口已暂停新增。请重试关闭。"),
    clock: t("系统时间早于上次记录，已暂停新增。请校准时间。"),
    ready: conflict
      ? t("历史状态已变化，请核对后重试。")
      : `${enabled ? t("已开启") : t("已关闭")} · ${records.length} ${t("条")}`,
  }[status];

  return (
    <section className="benchHistory" aria-labelledby={title}>
      <div className="bhHeader">
        <h2 id={title}>{t("本地测速历史")}</h2>
        <span role="status" data-warning={!ready || conflict}>
          {message}
        </span>
      </div>
      <p id={policy}>
        {t(
          "默认关闭。开启后在本机保存环境标签、任务与源、参数组和三轮汇总，最多 100 条，按小时保留 7 天。 不保存地址、端口、配置或错误。关闭停止新增，清空删除所有环境的历史并重置标签。",
        )}
      </p>
      <div className="bhControls">
        <label>
          <input
            type="checkbox"
            checked={enabled}
            aria-describedby={policy}
            disabled={
              pending ||
              (!ready && !((clock || status === "paused") && enabled))
            }
            onChange={(event) =>
              void change(store.setEnabled(event.currentTarget.checked))
            }
          />
          {t("保存本地历史")}
        </label>
        <label>
          {t("新记录环境")}
          <select
            value={environment}
            disabled={pending || !ready || !enabled}
            onChange={(event) =>
              void change(
                store.setEnvironment(Number(event.currentTarget.value)),
              )
            }
          >
            {ENVIRONMENTS.map((name, index) => (
              <option key={index} value={index}>
                {t(name)}
              </option>
            ))}
          </select>
        </label>
        {status === "unavailable" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setConflict(false);
              void store.refresh();
            }}
          >
            {t("重新读取")}
          </button>
        )}
        <button
          type="button"
          className="bhClear"
          disabled={
            pending ||
            !(ready || clock || corrupt) ||
            (!corrupt && !enabled && !records.length && !environment)
          }
          onClick={() => {
            setFilter(null);
            void change(store.clear());
          }}
        >
          {t("清空全部历史")}
        </button>
      </div>
      {records.length > 0 && (
        <div className="bhControls">
          <label>
            {t("查看环境趋势")}
            <select
              value={filter ?? "all"}
              onChange={(e) =>
                setFilter(
                  e.target.value === "all" ? null : Number(e.target.value),
                )
              }
            >
              <option value="all">{t("所有环境")}</option>
              {ENVIRONMENTS.map((name, i) => (
                <option key={i} value={i}>
                  {t(name)}
                </option>
              ))}
            </select>
          </label>
          {!groups.length && <small>{t("这个环境暂无记录。")}</small>}
        </div>
      )}
      {ready && !records.length && enabled && (
        <p>
          {t(
            "暂无记录。请完成三轮测速；单轮、取消或产物证据不一致的批次不保存。",
          )}
        </p>
      )}
      {groups.length > 0 && (
        <>
          <p>
            {t(
              "最新在前，时间按 UTC 小时显示。三轮全成功才显示中位耗时，向上取整到秒。条形仅在组内按比例绘制，不跨组排名。同组不同批次的产物、版本或大小也可能不同，耗时差异不代表网络变化。路径仅指测速参数，不证明实际首跳或 Clash 出站。",
            )}
          </p>
          <p>
            {t(
              "趋势从左到右按记录顺序排列，越高越慢，短横线表示未计时。筛选不改变新记录的环境。",
            )}
          </p>
          {groups.map(({ label, points, trend }, index) => (
            <details key={label} open={index === 0}>
              <summary>
                {label}{" "}
                <small>
                  · {points.length} {t("条")}
                </small>
                <span className="bhTrend" aria-hidden="true">
                  {trend.map(({ percent, iso, count, duration }, i) => (
                    <span
                      key={i}
                      title={`${iso.slice(0, 13)} UTC · ${count} · ${duration}`}
                      data-gap={percent === null}
                      style={
                        percent === null ? undefined : { height: `${percent}%` }
                      }
                    />
                  ))}
                </span>
              </summary>
              <ol>
                {points.map(({ iso, count, duration, percent }, i) => (
                  <li key={i}>
                    <time dateTime={iso}>
                      {iso.slice(0, -8).replace("T", " ")}
                    </time>
                    <span>{count}</span>
                    <span className="bhBar" aria-hidden="true">
                      {percent !== null && (
                        <span style={{ width: `${percent}%` }} />
                      )}
                    </span>
                    <span>{duration}</span>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
