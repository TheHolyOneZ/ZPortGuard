import { cx } from "@/lib/cx";

interface SegmentedProps<T extends string | number> {
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}

export function Segmented<T extends string | number>({ value, options, onChange, label, size = "md", className }: SegmentedProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const width = 100 / options.length;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx("relative inline-grid shrink-0 rounded-sm bg-sunken p-0.5 shadow-ring", size === "sm" ? "h-7" : "h-8", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const next = (index + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length;
        onChange(options[next].value);
        const group = e.currentTarget;
        requestAnimationFrame(() => group.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
      }}
    >
      <span
        aria-hidden
        className="t-transform absolute inset-y-0.5 left-0.5 rounded-xs bg-raised shadow-ring"
        style={{ width: `calc(${width}% - ${4 / options.length}px)`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={cx(
              "t-colors relative z-10 whitespace-nowrap rounded-xs px-2.5 font-[550] narrow",
              size === "sm" ? "text-12" : "text-13",
              on ? "text-fg" : "text-fg-3 hover:text-fg-2"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
