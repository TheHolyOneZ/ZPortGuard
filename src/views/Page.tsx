import { ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Page({ title, lead, actions, children, wide }: { title: string; lead?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cx("mx-auto px-6 pb-10 pt-5", wide ? "max-w-[960px]" : "max-w-[760px]")}>
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="display text-22">{title}</h1>
            {lead && <p className="mt-1 max-w-[62ch] text-13 text-fg-2">{lead}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}

export function Group({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("mb-6", className)}>
      <h2 className="text-13 font-[650]">{title}</h2>
      {note && <p className="mt-0.5 text-12 text-fg-3">{note}</p>}
      <div className="mt-2.5 divide-y divide-line-1 border-y border-line-1">{children}</div>
    </section>
  );
}

export function Row({ label, note, children }: { label: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <p className="text-13 font-[550]">{label}</p>
        {note && <p className="mt-0.5 max-w-[56ch] text-12 text-fg-3">{note}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
