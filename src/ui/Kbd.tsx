import { cx } from "@/lib/cx";

export function Kbd({ children, className }: { children: string; className?: string }) {
  return (
    <kbd className={cx("mono inline-flex h-[18px] items-center rounded-xs bg-sunken px-1 text-11 text-fg-3 shadow-ring", className)}>
      {children}
    </kbd>
  );
}
