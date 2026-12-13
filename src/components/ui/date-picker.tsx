import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AppPopover,
  AppPopoverContent,
  AppPopoverTrigger
} from "@/components/ui/popover";
import { DateResetButton } from "@/components/ui/date-navigation";
import { cn, toIsoDate } from "@/lib/utils";

export function AppDatePicker({
  id,
  value,
  onChange,
  placeholder,
  disabled = false,
  invalid = false,
  min,
  max,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  min?: string;
  max?: string;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? "zh-CN";
  const selected = value ? parseISO(value) : null;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(selected ?? new Date());
  const gridDays = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
        end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
      }),
    [month]
  );
  const weekdayLabels = eachDayOfInterval({
    start: new Date(2024, 0, 1),
    end: new Date(2024, 0, 7)
  }).map((day) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(day));

  const isDisabled = (date: Date) => {
    const key = toIsoDate(date);
    return Boolean((min && key < min) || (max && key > max));
  };

  return (
    <AppPopover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) setMonth(selected ?? new Date());
      }}
    >
      <AppPopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-invalid={invalid || ariaInvalid || undefined}
          className={cn(
            "flex h-control w-full items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 text-left text-[13px] text-ink outline-none transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] hover:border-primary/25 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-focus-ring/15 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted",
            !selected && "text-placeholder",
            invalid && "border-danger/55 focus-visible:border-danger focus-visible:ring-danger/15",
            className
          )}
        >
          <span className="truncate">
            {selected
              ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(selected)
              : placeholder ?? t("controls.selectDate")}
          </span>
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
        </button>
      </AppPopoverTrigger>
      <AppPopoverContent className="w-[286px] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMonth(subMonths(month, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            aria-label={t("controls.previousMonth")}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <p className="text-sm font-semibold text-ink">
            {new Intl.DateTimeFormat(locale, {
              year: "numeric",
              month: "long"
            }).format(month)}
          </p>
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setMonth(addMonths(month, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              aria-label={t("controls.nextMonth")}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-7">
          {weekdayLabels.map((label, index) => (
            <span
              key={`${label}-${index}`}
              className="py-1 text-center text-xs font-medium text-muted"
            >
              {label}
            </span>
          ))}
          {gridDays.map((day) => {
            const dayDisabled = isDisabled(day);
            const daySelected = selected ? isSameDay(day, selected) : false;
            const today = isSameDay(day, new Date());
            return (
              <button
                type="button"
                key={toIsoDate(day)}
                disabled={dayDisabled}
                onClick={() => {
                  onChange(toIsoDate(day));
                  setOpen(false);
                }}
                aria-label={new Intl.DateTimeFormat(locale, {
                  dateStyle: "long"
                }).format(day)}
                aria-pressed={daySelected}
                className={cn(
                  "mx-auto flex h-8 w-8 items-center justify-center rounded-md text-sm tabular-nums text-secondary transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:pointer-events-none disabled:opacity-30",
                  !isSameMonth(day, month) && "opacity-35",
                  today && !daySelected && "border border-primary/30 font-semibold text-primary",
                  daySelected && "bg-primary font-semibold text-on-primary hover:bg-primary"
                )}
              >
                {format(day, "d")}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
          <DateResetButton
            disabled={isDisabled(new Date())}
            onClick={() => {
              const today = new Date();
              if (isDisabled(today)) return;
              setMonth(today);
              onChange(toIsoDate(today));
              setOpen(false);
            }}
          >
            {t("actions.today")}
          </DateResetButton>
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-secondary transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              {t("actions.clear")}
            </button>
          ) : null}
        </div>
      </AppPopoverContent>
    </AppPopover>
  );
}
