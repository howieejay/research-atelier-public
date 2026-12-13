import { Laptop, Moon, Sun } from "lucide-react";
import { Card } from "@/components/ui/card";
import { AppToast as toast } from "@/components/ui/toast";
import { useTranslation } from "react-i18next";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { cn } from "@/lib/utils";
import { useTheme } from "@/theme/theme-context";

export function AppearanceSettings() {
  const { t } = useTranslation("settings");
  const themes = [
    {
      id: "light" as const,
      label: t("appearance.light"),
      icon: Sun
    },
    {
      id: "dark" as const,
      label: t("appearance.dark"),
      icon: Moon
    },
    {
      id: "system" as const,
      label: t("appearance.system"),
      icon: Laptop
    }
  ];
  const { mode: theme, setMode } = useTheme();

  const choose = async (nextTheme: "light" | "dark" | "system") => {
    try {
      await setMode(nextTheme);
      toast.success(t("appearance.updated"));
    } catch {
      // ThemeProvider retains the local preference if backend persistence fails.
    }
  };

  return (
    <SettingsPanel
      title={t("appearance.title")}
    >
      <div className="grid gap-3 md:grid-cols-3">
        {themes.map((item) => {
          const Icon = item.icon;
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => choose(item.id)}
              className={cn(
                "flex items-center gap-3 rounded-card border bg-surface p-3 text-left shadow-card transition hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active ? "border-primary ring-1 ring-primary/15" : "border-line"
              )}
              aria-pressed={active}
            >
              <div
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-xl",
                  active ? "bg-primary text-on-primary" : "bg-subtle text-secondary"
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-base font-semibold text-ink">{item.label}</span>
            </button>
          );
        })}
      </div>
      <Card className="overflow-hidden" data-theme-preview>
        <h2 className="border-b border-line px-4 py-3 text-base font-semibold text-ink sm:px-5 sm:py-4">
          {t("appearance.preview")}
        </h2>
        <div aria-hidden="true" className="grid items-start gap-3 bg-canvas p-3 sm:grid-cols-[120px_minmax(0,1fr)] sm:p-5">
          <div className="space-y-2 rounded-xl border border-line bg-sidebar p-3 sm:h-40">
            <div className="h-2 w-16 rounded-full bg-primary/30" />
            <div className="h-2 w-20 rounded-full bg-line" />
            <div className="h-2 w-14 rounded-full bg-line" />
          </div>
          <div className="min-w-0 rounded-xl border border-line bg-surface p-4 shadow-card">
            <div className="h-3 w-32 max-w-full rounded-full bg-ink/20" />
            <div className="mt-3 h-2 w-full rounded-full bg-line" />
            <div className="mt-2 h-2 w-4/5 rounded-full bg-line" />
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="h-16 rounded-lg bg-primary-soft" />
              <div className="h-16 rounded-lg bg-mint/10" />
              <div className="h-16 rounded-lg bg-purple/10" />
            </div>
          </div>
        </div>
      </Card>
    </SettingsPanel>
  );
}

