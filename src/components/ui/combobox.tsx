import { ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AppPopover,
  AppPopoverContent,
  AppPopoverTrigger
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface AppComboboxOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function AppCombobox({
  id,
  value,
  onValueChange,
  options,
  placeholder,
  placeholderValue,
  disabled = false,
  invalid = false,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: AppComboboxOption[];
  placeholder?: string;
  placeholderValue?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const selected = options.find((option) => option.value === value);
  const unset = value === placeholderValue || (!placeholderValue && (value === "__all__" || value === "__none__"));
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return options;
    return options.filter((option) =>
      `${option.label} ${option.description ?? ""}`
        .toLocaleLowerCase()
        .includes(normalized)
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setActiveIndex((current) =>
      Math.min(current, Math.max(0, filtered.length - 1))
    );
  }, [filtered.length]);

  const choose = (option: AppComboboxOption) => {
    if (option.disabled) return;
    onValueChange(option.value);
    setOpen(false);
  };

  return (
    <AppPopover open={open} onOpenChange={setOpen}>
      <AppPopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          aria-describedby={ariaDescribedBy}
          aria-invalid={invalid || ariaInvalid || undefined}
          disabled={disabled}
          className={cn(
            "flex h-control w-full shrink-0 items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 text-left text-sm text-ink outline-none transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] hover:border-primary/25 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-focus-ring/15 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted",
            (!selected || unset) && "text-placeholder",
            invalid && "border-danger/55 focus-visible:border-danger focus-visible:ring-danger/15",
            className
          )}
        >
          <span className="truncate">
            {(unset ? placeholder : selected?.label) ?? selected?.label ?? placeholder ?? t("controls.searchOptions")}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
        </button>
      </AppPopoverTrigger>
      <AppPopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[220px] p-1.5"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <div className="relative border-b border-line px-1 pb-1.5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((current) =>
                  Math.min(current + 1, Math.max(0, filtered.length - 1))
                );
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((current) => Math.max(0, current - 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                const option = filtered[activeIndex];
                if (option) choose(option);
              } else if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
              }
            }}
            placeholder={t("controls.searchOptions")}
            aria-label={t("controls.searchOptions")}
            aria-controls={listboxId}
            aria-activedescendant={
              filtered[activeIndex]
                ? `${listboxId}-option-${filtered[activeIndex].value}`
                : undefined
            }
            className="h-8 w-full rounded-md border border-transparent bg-transparent pl-8 pr-2 text-sm text-ink outline-none placeholder:text-muted focus:bg-surface-hover"
          />
        </div>
        <div
          id={listboxId}
          role="listbox"
          className="mt-1 max-h-64 overflow-y-auto overscroll-contain"
        >
          {filtered.length ? (
            filtered.map((option, index) => (
              <button
                key={option.value}
                id={`${listboxId}-option-${option.value}`}
                type="button"
                role="option"
                aria-selected={option.value === value}
                disabled={option.disabled}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
                className={cn(
                  "flex min-h-10 w-full items-center rounded-md px-2.5 py-1.5 text-left text-sm text-ink outline-none transition-colors disabled:pointer-events-none disabled:opacity-40",
                  index === activeIndex && "bg-surface-hover",
                  option.value === value && "bg-primary-soft text-primary"
                )}
              >
                <span className="min-w-0">
                  <span className="block break-words">{option.label}</span>
                  {option.description ? (
                    <span className="mt-0.5 block break-words text-[13px] text-muted">
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </button>
            ))
          ) : (
            <p className="px-3 py-6 text-center text-sm text-muted">
              {t("controls.noResults")}
            </p>
          )}
        </div>
      </AppPopoverContent>
    </AppPopover>
  );
}
