import { PortStatus } from "@/lib/api";
import { cx } from "@/lib/cx";

const fill: Record<PortStatus, string> = {
  clear: "bg-transparent shadow-[inset_0_0_0_1.5px_var(--fg-4)]",
  owned: "bg-owned",
  whitelisted: "bg-allowed",
  conflict: "bg-lamp shadow-[0_0_0_3px_var(--lamp-soft)]",
  hidden: "bg-fg-3",
};

export function Lamp({ status, className }: { status: PortStatus; className?: string }) {
  return <span aria-hidden className={cx("inline-block size-2 shrink-0 rounded-full", fill[status], className)} />;
}

export const STATUS_WORD: Record<PortStatus, string> = {
  clear: "free",
  owned: "yours",
  whitelisted: "allowed",
  conflict: "taken",
  hidden: "hidden",
};

export const STATUS_TEXT: Record<PortStatus, string> = {
  clear: "text-fg-3",
  owned: "text-owned-text",
  whitelisted: "text-allowed",
  conflict: "text-lamp-text",
  hidden: "text-fg-3",
};
