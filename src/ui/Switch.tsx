import { cx } from "@/lib/cx";

interface SwitchProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
  size?: "sm" | "md";
}

export function Switch({ checked, onChange, label, disabled, size = "md" }: SwitchProps) {
  const sm = size === "sm";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "t-colors relative inline-flex shrink-0 items-center rounded-full",
        sm ? "h-[18px] w-[30px]" : "h-5 w-[34px]",
        checked ? "bg-accent" : "bg-sunken shadow-ring",
        "disabled:opacity-40"
      )}
    >
      <span
        aria-hidden
        className={cx(
          "t-transform absolute left-[3px] rounded-full",
          sm ? "size-3" : "size-3.5",
          checked ? (sm ? "translate-x-3 bg-accent-ink" : "translate-x-3.5 bg-accent-ink") : "translate-x-0 bg-fg-3"
        )}
      />
    </button>
  );
}
