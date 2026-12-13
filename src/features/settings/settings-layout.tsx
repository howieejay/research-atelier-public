import { Database } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { settingsSections } from "@/components/layout/nav-config";

export function SettingsLayout() {
  const { t } = useTranslation("settings");
  return (
    <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <aside className="min-w-0 rounded-card border border-line bg-surface p-2 shadow-card lg:self-start">
        <div className="mb-1 flex items-center gap-2 px-2.5 py-2">
          <Database className="h-4 w-4 text-primary" aria-hidden="true" />
          <p className="text-[15px] font-semibold text-ink">{t("layout.title")}</p>
        </div>
        <nav
          className="flex gap-1 overflow-x-auto lg:flex-col"
          aria-label={t("layout.sectionsLabel")}
        >
          {settingsSections.map((section) => {
            const Icon = section.icon;
            return (
              <NavLink
                key={section.href}
                to={section.href}
                className={({ isActive }) =>
                  cn(
                    "flex h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-secondary transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:h-9",
                    isActive && "bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary"
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{t(section.labelKey)}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>
      <section className="min-w-0">
        <Outlet />
      </section>
    </div>
  );
}

export function SettingsPanel({
  title,
  action,
  children
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-6xl space-y-4 [&_label]:text-sm [&_input]:text-sm [&_[role=combobox]]:text-sm [&_button]:text-sm">
      <PageHeader title={title} actions={action} />
      {children}
    </div>
  );
}

