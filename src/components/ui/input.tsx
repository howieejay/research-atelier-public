import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes
} from "react";
import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export interface AppInputProps extends InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  clearable?: boolean;
  onClear?: () => void;
  containerClassName?: string;
  invalid?: boolean;
}

export const AppInput = forwardRef<HTMLInputElement, AppInputProps>(
  (
    {
      className,
      containerClassName,
      leadingIcon,
      trailingIcon,
      clearable = false,
      onClear,
      invalid = false,
      disabled,
      value,
      ...props
    },
    ref
  ) => {
    const { t } = useTranslation();
    const canClear =
      clearable && onClear && value !== undefined && String(value).length > 0;
    return (
      <div className={cn("relative w-full", containerClassName)}>
        {leadingIcon ? (
          <span className="pointer-events-none absolute left-3.5 top-1/2 flex -translate-y-1/2 items-center text-secondary [&_svg]:h-4 [&_svg]:w-4">
            {leadingIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          value={value}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          className={cn(
            "h-control w-full rounded-control border border-line bg-surface px-3 text-[13px] text-ink outline-none transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] placeholder:text-placeholder hover:border-primary/25 focus:border-primary focus:ring-2 focus:ring-focus-ring/15 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted",
            leadingIcon && "pl-10",
            (trailingIcon || canClear) && "pr-9",
            invalid && "border-danger/55 focus:border-danger focus:ring-danger/15",
            className
          )}
          {...props}
        />
        {canClear ? (
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-40"
            aria-label={t("actions.clear")}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : trailingIcon ? (
          <span className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center text-muted [&_svg]:h-4 [&_svg]:w-4">
            {trailingIcon}
          </span>
        ) : null}
      </div>
    );
  }
);
AppInput.displayName = "AppInput";

export interface AppTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  showCount?: boolean;
  invalid?: boolean;
  containerClassName?: string;
}

export const AppTextarea = forwardRef<HTMLTextAreaElement, AppTextareaProps>(
  (
    {
      className,
      containerClassName,
      showCount = false,
      invalid = false,
      maxLength,
      value,
      ...props
    },
    ref
  ) => {
    const count = value === undefined ? 0 : String(value).length;
    return (
      <div className={cn("relative w-full", containerClassName)}>
        <textarea
          ref={ref}
          value={value}
          maxLength={maxLength}
          aria-invalid={invalid || undefined}
          className={cn(
            "min-h-24 w-full resize-y rounded-control border border-line bg-surface px-3 py-2.5 text-[13px] leading-6 text-ink outline-none transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] placeholder:text-placeholder hover:border-primary/25 focus:border-primary focus:ring-2 focus:ring-focus-ring/15 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted",
            invalid && "border-danger/55 focus:border-danger focus:ring-danger/15",
            showCount && "pb-7",
            className
          )}
          {...props}
        />
        {showCount && maxLength ? (
          <span className="pointer-events-none absolute bottom-2 right-2.5 text-[10px] tabular-nums text-muted">
            {count}/{maxLength}
          </span>
        ) : null}
      </div>
    );
  }
);
AppTextarea.displayName = "AppTextarea";

export const AppSearchInput = forwardRef<HTMLInputElement, AppInputProps>(
  ({ className, placeholder, ...props }, ref) => (
    <AppInput
      ref={ref}
      type="search"
      clearable
      leadingIcon={<Search aria-hidden="true" />}
      placeholder={placeholder}
      className={className}
      {...props}
    />
  )
);
AppSearchInput.displayName = "AppSearchInput";

export const Input = AppInput;
export const Textarea = AppTextarea;
