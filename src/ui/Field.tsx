import { forwardRef, InputHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  icon?: ReactNode;
  invalid?: boolean;
  size?: "sm" | "md";
  wrapClassName?: string;
  mono?: boolean;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ icon, invalid, size = "md", wrapClassName, mono, className, ...rest }, ref) => (
    <label
      data-invalid={invalid ? "true" : undefined}
      className={cx("well flex min-w-0 items-center gap-2 px-2.5", size === "sm" ? "h-7" : "h-8", wrapClassName)}
    >
      {icon && <span className="flex shrink-0 text-fg-3 [&_svg]:size-3.5">{icon}</span>}
      <input
        ref={ref}
        spellCheck={false}
        autoComplete="off"
        className={cx("min-w-0 flex-1 bg-transparent text-13 outline-none", mono && "mono", className)}
        {...rest}
      />
    </label>
  )
);
Field.displayName = "Field";
