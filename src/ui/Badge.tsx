import { HTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

export type Tone = "neutral" | "accent" | "owned" | "lamp" | "danger" | "allowed";

const tones: Record<Tone, string> = {
  neutral: "bg-hover text-fg-2",
  accent: "bg-accent-soft text-accent-text",
  owned: "bg-owned-soft text-owned-text",
  lamp: "bg-lamp-soft text-lamp-text",
  danger: "bg-danger-soft text-danger-text",
  allowed: "bg-allowed-soft text-allowed",
};

export function Badge({ tone = "neutral", className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-5 shrink-0 items-center gap-1 rounded-xs px-1.5 text-12 font-[550] narrow", tones[tone], className)} {...rest}>
      {children}
    </span>
  );
}
