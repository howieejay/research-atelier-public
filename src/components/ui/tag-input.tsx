import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export function AppTagInput({
  id,
  value,
  onValueChange,
  placeholder,
  maxTags = 20,
  disabled = false,
  invalid = false,
  className,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid
}: {
  id?: string;
  value: string[];
  onValueChange: (value: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");

  const addTags = (raw: string) => {
    const next = [...value];
    for (const tag of raw.split(",")) {
      const normalized = tag.trim().slice(0, 40);
      if (normalized && !next.includes(normalized) && next.length < maxTags) {
        next.push(normalized);
      }
    }
    onValueChange(next);
    setDraft("");
  };

  return (
    <div
      className={cn(
        "flex min-h-control w-full flex-wrap items-center gap-1.5 rounded-control border border-line bg-surface px-2 py-1.5 transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] focus-within:border-primary focus-within:ring-2 focus-within:ring-focus-ring/15",
        invalid && "border-danger/55 focus-within:border-danger focus-within:ring-danger/15",
        disabled && "cursor-not-allowed bg-subtle opacity-60",
        className
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex h-6 max-w-full items-center gap-1 rounded-md border border-line bg-subtle px-2 text-[11px] text-secondary"
        >
          <span className="truncate">{tag}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onValueChange(value.filter((item) => item !== tag))}
            className="rounded-sm text-muted transition hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            aria-label={t("controls.removeTag", { tag })}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        disabled={disabled || value.length >= maxTags}
        onChange={(event) => {
          const next = event.target.value;
          if (next.includes(",")) addTags(next);
          else setDraft(next);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            addTags(draft);
          } else if (event.key === "Backspace" && !draft && value.length) {
            onValueChange(value.slice(0, -1));
          }
        }}
        onBlur={() => {
          if (draft.trim()) addTags(draft);
        }}
        placeholder={value.length ? t("controls.addTag") : placeholder}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || ariaInvalid || undefined}
        className="h-6 min-w-24 flex-1 border-0 bg-transparent px-1 text-[13px] text-ink outline-none placeholder:text-placeholder disabled:cursor-not-allowed"
      />
    </div>
  );
}

export const AppMultiSelect = AppTagInput;
