import { Clock3 } from "lucide-react";
import { useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const timePartClass = "min-h-11 [appearance:textfield] text-center text-base tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

export function AppTimePicker({
  id,
  label,
  value,
  onChange,
  onBlur,
  invalid,
  ref,
  "aria-describedby": ariaDescribedBy
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  invalid?: boolean;
  ref?: Ref<HTMLButtonElement>;
  "aria-describedby"?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState("");
  const [minute, setMinute] = useState("");
  const valid = /^\d{1,2}$/.test(hour) && Number(hour) < 24 &&
    (minute === "" || (/^\d{1,2}$/.test(minute) && Number(minute) < 60));

  const commit = (time: string) => {
    onChange(time);
    onBlur();
    setOpen(false);
  };

  const confirm = () => {
    if (valid) commit(`${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`);
  };

  return (
    <AppPopover open={open} onOpenChange={(nextOpen) => {
      if (nextOpen) {
        const [savedHour = "", savedMinute = ""] = value.split(":");
        setHour(savedHour);
        setMinute(savedMinute);
      }
      setOpen(nextOpen);
    }}>
      <AppPopoverTrigger asChild>
        <Button
          id={id}
          ref={ref}
          type="button"
          className={cn(
            "w-full justify-between px-3 text-sm tabular-nums",
            !value && "text-secondary",
            invalid && "border-danger/55 focus-visible:ring-danger"
          )}
          aria-label={`${label} · ${value ? value.slice(0, 5) : t("controls.selectTime")}`}
          aria-describedby={ariaDescribedBy}
          aria-invalid={invalid || undefined}
        >
          <span>{value ? value.slice(0, 5) : t("controls.selectTime")}</span>
          <Clock3 className="h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
        </Button>
      </AppPopoverTrigger>
      <AppPopoverContent aria-label={label} className="w-60 max-w-[var(--radix-popover-content-available-width)] p-3">
        <div
          className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              confirm();
            }
          }}
        >
          <label className="space-y-1 text-sm font-medium text-secondary">
            <span>{t("controls.timeHour")}</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={23}
              placeholder="00"
              value={hour}
              onChange={(event) => setHour(event.target.value)}
              onFocus={(event) => event.target.select()}
              className={timePartClass}
            />
          </label>
          <span className="pb-3 font-semibold text-secondary" aria-hidden="true">:</span>
          <label className="space-y-1 text-sm font-medium text-secondary">
            <span>{t("controls.timeMinute")}</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              placeholder="00"
              value={minute}
              onChange={(event) => setMinute(event.target.value)}
              onFocus={(event) => event.target.select()}
              className={timePartClass}
            />
          </label>
        </div>
        <div className="mt-3 flex items-center justify-end gap-2">
          {value && (
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => commit("")}>
              {t("actions.clear")}
            </Button>
          )}
          <Button type="button" variant="primary" className="min-h-11" disabled={!valid} onClick={confirm}>
            {t("actions.confirm")}
          </Button>
        </div>
      </AppPopoverContent>
    </AppPopover>
  );
}
