import { Check, ChevronDown, Pipette } from "lucide-react";
import { useEffect, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/ui/popover";
import {
  DEFAULT_PROJECT_COLOR, hexToHsl, hexToRgb, hslToHex, normalizeHex, rgbToHex, type ColorChannels
} from "@/features/projects/project-colors";

const colors = [
  ["sage", DEFAULT_PROJECT_COLOR],
  ["indigo", "#5B67D8"],
  ["blue", "#2676C8"],
  ["teal", "#187E7C"],
  ["green", "#387855"],
  ["olive", "#72803B"],
  ["amber", "#B17424"],
  ["orange", "#C45D30"],
  ["red", "#BA4756"],
  ["purple", "#8D58A8"],
  ["slate", "#627287"],
  ["stone", "#82786D"]
] as const;
const formats = ["RGB", "HEX", "HSL"] as const;
const channels = {
  RGB: [
    { key: "red", short: "R", max: 255 },
    { key: "green", short: "G", max: 255 },
    { key: "blue", short: "B", max: 255 }
  ],
  HSL: [
    { key: "hue", short: "H", max: 360 },
    { key: "saturation", short: "S", max: 100 },
    { key: "lightness", short: "L", max: 100 }
  ]
};

type EyeDropperConstructor = new () => {
  open: (options: { signal: AbortSignal }) => Promise<{ sRGBHex: string }>;
};

export function ProjectColorPicker({
  id,
  value,
  onChange,
  onBlur,
  ref,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  ref?: Ref<HTMLButtonElement>;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [format, setFormat] = useState<(typeof formats)[number]>("RGB");
  const [hslDraft, setHslDraft] = useState<ColorChannels | null>(null);
  const [sampling, setSampling] = useState(false);
  const [samplingFailed, setSamplingFailed] = useState(false);
  const samplingRequest = useRef<AbortController | null>(null);
  const nativePicker = useRef<HTMLInputElement>(null);
  const EyeDropper = (window as Window & { EyeDropper?: EyeDropperConstructor }).EyeDropper;
  const useNativePicker = !EyeDropper || samplingFailed;
  const selected = normalizeHex(value);
  const custom = normalizeHex(draft);
  const preview = custom ?? selected ?? DEFAULT_PROJECT_COLOR;
  const levels = format === "HSL" ? hslDraft ?? hexToHsl(preview) : hexToRgb(preview);

  useEffect(() => () => samplingRequest.current?.abort(), []);

  const changeDraft = (color: string) => {
    setDraft(color);
    setHslDraft(null);
  };
  const apply = (color: string) => {
    samplingRequest.current?.abort();
    setSampling(false);
    onChange(color);
    onBlur();
    setOpen(false);
  };
  const changeChannel = (index: number, value: number) => {
    const next: ColorChannels = [...levels];
    next[index] = value;
    if (format === "HSL") {
      // Keep the chosen hue even when the preview has zero saturation.
      setHslDraft(next);
      setDraft(hslToHex(next));
    } else {
      changeDraft(rgbToHex(next));
    }
  };
  const sample = async () => {
    if (!EyeDropper || samplingFailed) {
      nativePicker.current?.click();
      return;
    }
    if (samplingRequest.current) return;
    const request = new AbortController();
    samplingRequest.current = request;
    setSampling(true);
    try {
      const { sRGBHex } = await new EyeDropper().open({ signal: request.signal });
      if (!request.signal.aborted) changeDraft(sRGBHex);
    } catch (error) {
      if (!request.signal.aborted && !(error instanceof DOMException && error.name === "AbortError")) {
        setSamplingFailed(true);
      }
    } finally {
      if (samplingRequest.current === request) {
        samplingRequest.current = null;
        if (!request.signal.aborted) setSampling(false);
      }
    }
  };

  return (
    <AppPopover open={open} onOpenChange={(nextOpen) => {
      if (nextOpen) {
        changeDraft(value);
        setSamplingFailed(false);
      } else {
        samplingRequest.current?.abort();
        setSampling(false);
      }
      setOpen(nextOpen);
    }}>
      <AppPopoverTrigger asChild>
        <Button
          id={id}
          ref={ref}
          type="button"
          className="w-full justify-start gap-2 px-3 aria-[invalid=true]:border-danger/55"
          aria-label={`${t("form.color")} · ${value}`}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid || undefined}
          onMouseDown={(event) => {
            // Open before a validation message can move the trigger away from the pointer.
            if (event.button === 0) event.preventDefault();
          }}
        >
          <span className="h-5 w-5 shrink-0 rounded-md border border-black/10 dark:border-white/15" style={selected ? { backgroundColor: selected } : undefined} aria-hidden="true" />
          <span className="font-mono text-sm uppercase">{value}</span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
        </Button>
      </AppPopoverTrigger>
      <AppPopoverContent
        aria-label={t("form.color")}
        side="top"
        onInteractOutside={(event) => {
          if (samplingRequest.current) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (samplingRequest.current) {
            event.preventDefault();
            samplingRequest.current.abort();
            setSampling(false);
          }
        }}
        className="max-h-[var(--radix-popover-content-available-height)] w-[272px] max-w-[var(--radix-popover-content-available-width)] overflow-y-auto p-3"
      >
        <div className="grid grid-cols-4 gap-1">
          {colors.map(([name, hex]) => (
            <button
              key={hex}
              type="button"
              className="flex h-11 items-center justify-center rounded-control border border-transparent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring aria-pressed:border-primary"
              aria-label={`${t(`form.colorNames.${name}`)} · ${hex}`}
              aria-pressed={selected === hex}
              title={t(`form.colorNames.${name}`)}
              onClick={() => apply(hex)}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-black/10 dark:border-white/15" style={{ backgroundColor: hex }} aria-hidden="true">
                {selected === hex && <Check className="h-4 w-4 rounded-full bg-surface p-0.5 text-ink" />}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-2 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-control bg-subtle p-1" role="group" aria-label={t("form.colorFormat")}>
              {formats.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={format === option}
                  className="min-h-9 rounded-md px-2 text-xs font-semibold text-secondary outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
                  onClick={() => {
                    if (option !== format && !custom) changeDraft(preview);
                    setFormat(option);
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-11 p-0"
              aria-label={t(useNativePicker ? "form.systemColorPicker" : "form.eyeDropper")}
              title={t(useNativePicker ? "form.systemColorPicker" : "form.eyeDropper")}
              disabled={sampling}
              onClick={() => void sample()}
            >
              <Pipette className="h-4 w-4" aria-hidden="true" />
            </Button>
            {useNativePicker && (
              <input
                ref={nativePicker}
                type="color"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                value={preview}
                onChange={(event) => changeDraft(event.target.value)}
              />
            )}
          </div>
          {samplingFailed && <p role="status" className="mt-2 text-sm text-secondary">{t("form.eyeDropperFallback")}</p>}
          {format !== "HEX" && (
            <div className="mt-2 space-y-1">
              {channels[format].map(({ key, short, max }, index) => {
                const level = levels[index] ?? 0;
                const label = t(`form.colorNames.${key}`);
                const step = format === "RGB" ? 1 : 0.1;
                return (
                  <div key={key} className="grid grid-cols-[1rem_minmax(0,1fr)_4rem] items-center gap-2 text-sm text-secondary">
                    <span aria-hidden="true">{short}</span>
                    <input
                      type="range"
                      min={0}
                      max={max}
                      step={step}
                      value={level}
                      aria-label={label}
                      className="h-9 min-w-0 accent-primary"
                      onChange={(event) => changeChannel(index, event.target.valueAsNumber)}
                    />
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={max}
                      step={step}
                      aria-label={label}
                      value={Number(level.toFixed(format === "RGB" ? 0 : 1))}
                      className="px-1.5 text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      onChange={(event) => {
                        const next = event.target.valueAsNumber;
                        if (Number.isFinite(next)) changeChannel(index, Math.min(max, Math.max(0, next)));
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-2 flex items-center gap-2">
            <Input
              aria-label={t("form.colorHex")}
              value={draft}
              invalid={!custom}
              readOnly={format !== "HEX"}
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 font-mono text-sm uppercase"
              leadingIcon={<span className="h-4 w-4 rounded-sm border border-black/10 dark:border-white/15" style={{ backgroundColor: preview }} />}
              onChange={(event) => changeDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (custom && !sampling) apply(custom);
                }
              }}
            />
            <Button type="button" variant="primary" className="min-h-11" disabled={!custom || sampling} onClick={() => custom && apply(custom)}>
              {t("common:actions.confirm")}
            </Button>
          </div>
        </div>
      </AppPopoverContent>
    </AppPopover>
  );
}
