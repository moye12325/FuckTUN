import { useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { useText } from "./Language";

export function Dialog({
  children,
  close,
}: {
  children: React.ReactNode;
  close: () => void;
}) {
  const t = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const heading = dialog.querySelector("h2");
    if (heading) heading.id = title;
    // Close before React removes the node so native focus restoration still runs.
    dialog.showModal();
    return () => dialog.close();
  }, [title]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <button className="plain close" onClick={close} aria-label={t("关闭")}>
        <X />
      </button>
      {children}
    </dialog>
  );
}
