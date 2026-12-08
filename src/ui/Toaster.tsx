import { X } from "lucide-react";
import { useToasts } from "@/store/toast";
import { cx } from "@/lib/cx";

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[min(420px,calc(100vw-32px))] -translate-x-1/2 flex-col items-stretch gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-3 rounded-md bg-raised px-3.5 py-2.5 shadow-pop"
          style={{ animation: "toast-in var(--dur-3) var(--ease-settle)" }}
        >
          <span
            aria-hidden
            className={cx("mt-1.5 size-2 shrink-0 rounded-full", t.tone === "error" ? "bg-danger" : t.tone === "done" ? "bg-owned" : "bg-accent")}
          />
          <div className="min-w-0 flex-1">
            <p className={cx("text-13 font-[600]", t.tone === "error" ? "text-danger-text" : "text-fg")}>{t.title}</p>
            {t.description && <p className="mt-0.5 text-12 text-fg-2">{t.description}</p>}
          </div>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
              className="t-colors h-6 shrink-0 rounded-xs px-2 text-12 font-[600] text-accent-text hover:bg-accent-soft"
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="t-colors -mr-1 flex size-6 shrink-0 items-center justify-center rounded-xs text-fg-3 hover:bg-hover hover:text-fg">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
