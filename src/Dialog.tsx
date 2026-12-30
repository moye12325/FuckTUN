import { useEffect, useRef } from "react";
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
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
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
