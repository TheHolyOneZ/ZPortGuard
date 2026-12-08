import { ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Empty({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex max-w-[44ch] flex-col items-start gap-2 px-6 py-10", className)}>
      <p className="display text-17 text-fg">{title}</p>
      {children && <div className="text-13 text-fg-2">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skeleton", className)} />;
}
