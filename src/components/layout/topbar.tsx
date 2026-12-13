import {
  ArrowLeft,
  Bell,
  CircleUserRound,
  Menu,
  Search
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from "@/components/ui/dropdown";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { getBreadcrumbs } from "@/components/layout/nav-config";
import { ThemeSwitcher } from "@/theme/theme-switcher";
import { Tooltip } from "@/components/ui/tooltip";
import { AccountMenu } from "@/components/layout/account-menu";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

export function Topbar() {
  const { t } = useTranslation(["common", "settings"]);
  const breadcrumbs = getBreadcrumbs(useLocation().pathname);
  const hasParentOnly = breadcrumbs.length > 1 && Boolean(breadcrumbs.at(-1)?.href);
  const hasStaticParent = breadcrumbs.length > 1 && !breadcrumbs[0]?.href;
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  const setMobileOpen = useUiStore((state) => state.setMobileNavOpen);
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);

  return (
    <header
      className={cn(
        "topbar fixed right-0 top-0 z-20 flex h-[60px] items-center gap-1.5 border-b border-line bg-canvas px-3 sm:gap-3 sm:px-4 md:px-6",
        sidebarCollapsed ? "lg:left-[68px]" : "lg:left-[248px]"
      )}
    >
      <Button
        variant="icon"
        className="shrink-0 lg:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label={t("topbar.openNavigation")}
        data-mobile-nav-trigger
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Button>
      <nav aria-label={t("topbar.breadcrumbLabel")} className="min-w-0 flex-1">
        <ol className={cn(
          "flex min-w-0 items-center gap-1.5 text-[13px] sm:gap-2 sm:text-sm",
          hasStaticParent && "max-[359px]:flex-col max-[359px]:items-start max-[359px]:gap-0.5"
        )}>
          {breadcrumbs.map((item, index) => {
            const label = t(item.labelKey);
            const isCurrent = !item.href && index === breadcrumbs.length - 1;
            return (
              <li
                key={item.labelKey}
                className={cn(
                  "flex min-w-0 max-w-full items-center gap-1.5 sm:gap-2",
                  index === 0 && item.href && "shrink-0",
                  hasParentOnly && index === 0 && "hidden sm:flex"
                )}
              >
                {index > 0 ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "text-muted",
                      hasParentOnly && "hidden sm:inline",
                      hasStaticParent && "max-[359px]:hidden"
                    )}
                  >
                    /
                  </span>
                ) : null}
                {item.href ? (
                  <Link
                    to={item.href}
                    aria-label={label}
                    title={label}
                    className="inline-flex h-9 min-w-6 items-center gap-1 rounded-control text-secondary transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <ArrowLeft
                      aria-hidden="true"
                      className={cn("h-4 w-4 shrink-0", hasParentOnly ? "sm:hidden" : "min-[450px]:hidden")}
                    />
                    <span className={cn("hidden truncate", hasParentOnly ? "min-[390px]:inline" : "min-[450px]:inline")}>{label}</span>
                  </Link>
                ) : (
                  <span
                    aria-current={isCurrent ? "page" : undefined}
                    title={label}
                    className={cn(
                      "line-clamp-2 break-words leading-tight",
                      isCurrent ? "font-semibold text-ink" : "text-secondary max-[359px]:text-[11px]"
                    )}
                  >
                    {label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        <Tooltip label={`${t("topbar.searchLabel")} · Ctrl + K`}>
          <Button
            variant="icon"
            onClick={() => setCommandOpen(true)}
            aria-label={t("topbar.openSearch")}
            aria-keyshortcuts="Control+K"
            data-global-search-trigger
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" data-search-icon />
          </Button>
        </Tooltip>

        <LanguageSwitcher />
        <ThemeSwitcher />

        <Tooltip label={t("topbar.notifications")}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="icon" aria-label={t("topbar.notifications")}>
                <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel>{t("topbar.notifications")}</DropdownMenuLabel>
              <div className="mx-2 my-3 rounded-xl border border-dashed border-line px-4 py-6 text-center">
                <p className="text-xs font-medium text-secondary">
                  {t("topbar.notificationsEmpty")}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  {t("topbar.notificationsHint")}
                </p>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </Tooltip>

        <AccountMenu
          trigger={() => (
            <button
              type="button"
              className="ml-0.5 flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-surface bg-primary-soft text-primary shadow-card transition hover:border-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={t("topbar.userMenu")}
            >
              <CircleUserRound className="h-[19px] w-[19px]" aria-hidden="true" />
            </button>
          )}
        />
      </div>
    </header>
  );
}
