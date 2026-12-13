import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Laptop, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useTheme } from "@/theme/theme-context";
import type { ThemeMode } from "@/theme/theme";

const options: Array<{
  mode: ThemeMode;
  labelKey: string;
  icon: typeof Sun;
}> = [
  { mode: "light", labelKey: "theme.light", icon: Sun },
  { mode: "dark", labelKey: "theme.dark", icon: Moon },
  { mode: "system", labelKey: "theme.system", icon: Laptop }
];

export function ThemeSwitcher() {
  const { t } = useTranslation();
  const { mode, resolvedTheme, setMode, toggleTheme } = useTheme();
  const ToggleIcon = resolvedTheme === "dark" ? Moon : Sun;
  const directAction = t(
    resolvedTheme === "dark" ? "theme.switchToLight" : "theme.switchToDark"
  );

  return (
    <div className="inline-flex h-9 items-center overflow-hidden rounded-full border border-line bg-surface shadow-card">
      <Tooltip label={directAction}>
        <button
          type="button"
          onClick={() => void toggleTheme()}
          className="flex h-9 w-9 items-center justify-center text-secondary transition hover:bg-surface-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          aria-label={directAction}
        >
          <ToggleIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </Tooltip>
      <DropdownPrimitive.Root>
        <DropdownPrimitive.Trigger asChild>
          <button
            type="button"
            className="hidden h-9 w-6 items-center justify-center border-l border-line text-muted transition hover:bg-surface-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:flex"
            aria-label={t("theme.menuLabel")}
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </DropdownPrimitive.Trigger>
        <DropdownPrimitive.Portal>
          <DropdownPrimitive.Content
            align="end"
            sideOffset={6}
            className="z-[70] min-w-48 rounded-xl border border-line bg-surface p-1.5 text-[13px] text-ink shadow-float"
          >
            <DropdownPrimitive.Label className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t("theme.menuLabel")}
            </DropdownPrimitive.Label>
            {options.map((option) => {
              const Icon = option.icon;
              const selected = mode === option.mode;
              return (
                <DropdownPrimitive.Item
                  key={option.mode}
                  onSelect={() => void setMode(option.mode)}
                  className={cn(
                    "flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none transition data-[highlighted]:bg-subtle",
                    selected && "bg-primary-soft text-primary"
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="flex-1">{t(option.labelKey)}</span>
                  {selected ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : null}
                </DropdownPrimitive.Item>
              );
            })}
            {mode === "system" ? (
              <DropdownPrimitive.Label className="px-2.5 pb-1.5 pt-1 text-[10px] text-muted">
                {resolvedTheme === "dark"
                  ? t("theme.systemDark")
                  : t("theme.systemLight")}
              </DropdownPrimitive.Label>
            ) : null}
          </DropdownPrimitive.Content>
        </DropdownPrimitive.Portal>
      </DropdownPrimitive.Root>
    </div>
  );
}
