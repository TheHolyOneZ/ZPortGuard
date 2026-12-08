import { ReactNode, useEffect, useRef } from "react";
import { gsap, reducedMotion } from "@/lib/motion";
import { cx } from "@/lib/cx";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: number;
  labelledBy?: string;
}

export function Dialog({ open, onClose, title, description, children, footer, width = 520 }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      if (!reducedMotion()) {
        gsap.fromTo(el, { y: 8, scale: 0.985, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.24, ease: "power3.out", clearProps: "transform,opacity,visibility" });
      }
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        closeRef.current();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) closeRef.current();
      }}
      className={cx("m-auto max-h-[min(640px,calc(100vh-48px))] max-w-[calc(100vw-32px)] overflow-hidden rounded-lg bg-panel p-0 text-fg shadow-dialog")}
      style={{ width }}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <div className="px-5 pb-3 pt-5">
            <h2 className="display text-17">{title}</h2>
            {description && <div className="mt-1 text-13 text-fg-2">{description}</div>}
          </div>
          {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>}
          {footer && <div className="flex items-center justify-end gap-2 border-t border-line-1 bg-ground/40 px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
