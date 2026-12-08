import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cx } from "@/lib/cx";

export interface ListOption<T> {
  value: T;
  label: string;
  hint?: string;
  aside?: ReactNode;
}

interface ListboxProps<T> {
  value: T;
  options: ListOption<T>[];
  onChange: (value: T) => void;
  label: string;
  prefix?: string;
  footer?: ReactNode;
  align?: "left" | "right";
  className?: string;
  buttonClassName?: string;
  bare?: boolean;
}

export function Listbox<T extends string | number>({ value, options, onChange, label, prefix, footer, align = "left", className, buttonClassName, bare }: ListboxProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    requestAnimationFrame(() => list.current?.focus());
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const pick = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
    root.current?.querySelector<HTMLButtonElement>("button")?.focus();
  };

  return (
    <div ref={root} className={cx("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cx(
          "t-colors inline-flex max-w-full items-center gap-2 rounded-sm pl-2.5 pr-2 text-13",
          bare ? "h-7 hover:bg-hover" : "h-8 bg-sunken shadow-ring hover:shadow-[inset_0_0_0_1px_var(--line-3)]",
          buttonClassName
        )}
      >
        {prefix && <span className="text-fg-3">{prefix}</span>}
        <span className="truncate font-[550]">{current?.label ?? "Choose"}</span>
        <ChevronDown aria-hidden className={cx("t-transform ml-auto size-3.5 shrink-0 text-fg-3", open && "rotate-180")} />
      </button>
      {open && (
        <div
          className={cx(
            "absolute top-[calc(100%+6px)] z-50 min-w-full w-max max-w-[320px] rounded-md bg-raised p-1 shadow-pop",
            align === "right" ? "right-0" : "left-0"
          )}
          style={{ animation: "toast-in var(--dur-2) var(--ease-settle)" }}
        >
          <ul
            ref={list}
            id={id}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            className="max-h-72 overflow-y-auto outline-none"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(options.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(active);
              } else if (e.key === "Escape" || e.key === "Tab") {
                e.preventDefault();
                setOpen(false);
                root.current?.querySelector<HTMLButtonElement>("button")?.focus();
              }
            }}
          >
            {options.map((o, i) => {
              const selected = o.value === value;
              return (
                <li
                  key={String(o.value)}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(i)}
                  className={cx("flex h-8 items-center gap-2 rounded-sm pl-2 pr-2.5 text-13", i === active ? "bg-hover text-fg" : "text-fg-2")}
                >
                  <Check aria-hidden className={cx("size-3.5 shrink-0", selected ? "text-accent-text" : "invisible")} />
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="text-12 text-fg-3">{o.hint}</span>}
                  {o.aside}
                </li>
              );
            })}
          </ul>
          {footer && <div className="mt-1 border-t border-line-1 pt-1">{footer}</div>}
        </div>
      )}
    </div>
  );
}
