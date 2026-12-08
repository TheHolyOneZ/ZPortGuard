import { forwardRef, ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ButtonSize = "xs" | "sm" | "md";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  kbd?: string;
}

const sizes: Record<ButtonSize, string> = {
  xs: "h-6 px-2 text-12 gap-1 rounded-xs",
  sm: "h-7 px-2.5 text-12 gap-1.5 rounded-sm",
  md: "h-8 px-3 text-13 gap-2 rounded-sm",
};

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-[color-mix(in_oklab,var(--accent)_88%,white)] active:bg-[color-mix(in_oklab,var(--accent)_86%,black)]",
  secondary: "bg-raised text-fg shadow-ring hover:shadow-[inset_0_0_0_1px_var(--line-3)] active:bg-press",
  quiet: "text-fg-2 hover:bg-hover hover:text-fg active:bg-press",
  danger: "text-danger-text hover:bg-danger-soft active:bg-[color-mix(in_oklab,var(--danger)_18%,transparent)]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", size = "md", loading, icon, kbd, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      className={cx(
        "t-colors inline-flex shrink-0 items-center justify-center whitespace-nowrap font-[550] narrow select-none",
        "disabled:opacity-45 disabled:pointer-events-none",
        sizes[size],
        variants[variant],
        className
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {kbd && (
        <kbd
          className={cx(
            "mono ml-0.5 rounded-xs px-1 text-11 leading-4",
            variant === "primary" ? "bg-[color-mix(in_oklab,var(--accent-ink)_14%,transparent)]" : "bg-sunken text-fg-3"
          )}
        >
          {kbd}
        </kbd>
      )}
    </button>
  )
);
Button.displayName = "Button";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx("inline-block size-3 animate-spin rounded-full border-[1.5px] border-current border-r-transparent", className)}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: "sm" | "md";
  tone?: "quiet" | "danger";
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, size = "md", tone = "quiet", className, children, ...rest }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "t-colors inline-flex shrink-0 items-center justify-center rounded-sm",
        size === "sm" ? "size-7" : "size-8",
        tone === "danger" ? "text-fg-3 hover:bg-danger-soft hover:text-danger-text" : "text-fg-3 hover:bg-hover hover:text-fg",
        "disabled:opacity-40 disabled:pointer-events-none [&_svg]:size-4",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
);
IconButton.displayName = "IconButton";
