import {
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  X
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LogoMark } from "@/components/brand/logo";
import {
  navGroups,
  sidebarToolItems,
  type NavItem
} from "@/components/layout/nav-config";
import { WorkspaceTrashButton } from "@/components/feature/record-trash";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { AccountMenu } from "@/components/layout/account-menu";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

export function Sidebar() {
  const { t } = useTranslation();
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const setCollapsed = useUiStore((state) => state.setSidebarCollapsed);
  const mobileOpen = useUiStore((state) => state.mobileNavOpen);
  const setMobileOpen = useUiStore((state) => state.setMobileNavOpen);
  const compact = collapsed && !mobileOpen;

  return (
    <>
      <button
        type="button"
        className={cn(
          "fixed inset-0 z-30 bg-scrim/55 backdrop-blur-[1px] transition-opacity lg:hidden",
          mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
        aria-label={t("topbar.closeNavigation")}
        onClick={() => setMobileOpen(false)}
      />
      <aside
        className={cn(
          "sidebar fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line bg-sidebar transition-[width,transform] duration-[var(--motion-base)]",
          collapsed ? "sidebar-collapsed" : "sidebar-expanded",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
        aria-label={t("topbar.openNavigation")}
      >
        <header className="flex h-[76px] shrink-0 items-center gap-2.5 border-b border-line/80 px-3">
          <LogoMark className="h-10 w-10" />
          {!compact ? (
            <p className="min-w-0 flex-1 translate-y-px truncate text-[15px] font-semibold tracking-[-0.025em] text-ink">
              {t("app.name")}
            </p>
          ) : null}
          <Button
            variant="icon"
            className="hidden h-8 w-8 shrink-0 text-muted lg:inline-flex"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={t(
              collapsed ? "topbar.expandSidebar" : "topbar.collapseSidebar"
            )}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="icon"
            className="h-8 w-8 shrink-0 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label={t("topbar.closeNavigation")}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </header>

        <nav
          aria-label={t("topbar.openNavigation")}
          className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 pt-[15px]"
        >
          {navGroups.map((group, groupIndex) => (
            <section
              key={group.labelKey}
              aria-labelledby={group.labelKey}
              className={cn(groupIndex > 0 && "mt-2.5 border-t border-line pt-2.5")}
            >
              <h2
                id={group.labelKey}
                className={cn(
                  "mb-[5px] px-2.5 text-[13px] font-bold leading-[18px] text-ink",
                  compact && "sr-only"
                )}
              >
                {t(group.labelKey)}
              </h2>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <SidebarNavItem
                    key={item.href}
                    item={item}
                    compact={compact}
                    label={t(item.labelKey)}
                    onNavigate={() => setMobileOpen(false)}
                  />
                ))}
              </div>
            </section>
          ))}
        </nav>

        <footer className="shrink-0 border-t border-line bg-sidebar px-2.5 py-2.5">
          <div className="space-y-0.5">
            <WorkspaceTrashButton sidebar compact={compact} onOpen={() => setMobileOpen(false)} />
            {sidebarToolItems.map((item) => (
              <SidebarNavItem
                key={item.href}
                item={item}
                compact={compact}
                label={t(item.labelKey)}
                onNavigate={() => setMobileOpen(false)}
              />
            ))}
          </div>

          <AccountMenu
            side={mobileOpen ? "top" : "right"}
            align={mobileOpen ? "start" : "end"}
            onNavigate={() => setMobileOpen(false)}
            trigger={({ displayName, serviceLabel, serviceTone }) => {
              const dot = serviceTone === "success" ? "bg-mint" : serviceTone === "warning" ? "bg-cream" : "bg-danger";
              return (
                <button
                  type="button"
                  aria-label={t("topbar.userMenu")}
                  aria-description={serviceLabel}
                  className={cn("mt-2 flex w-full items-center gap-2 rounded-control px-1.5 py-1.5 text-left hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring", compact && "justify-center px-0")}
                >
                  <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-secondary">
                    <CircleUserRound className="size-[17px]" aria-hidden="true" />
                    {compact && <span className={cn("absolute bottom-0 right-0 size-2 rounded-full ring-1 ring-sidebar", dot)} aria-hidden="true" />}
                  </span>
                  {!compact && <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{displayName}</span>}
                  {!compact && <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden="true" />}
                </button>
              );
            }}
          />
        </footer>
      </aside>
    </>
  );
}

function SidebarNavItem({
  item,
  compact,
  label,
  onNavigate
}: {
  item: NavItem;
  compact: boolean;
  label: string;
  onNavigate: () => void;
}) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={item.href}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "relative flex h-11 items-center gap-2.5 rounded-control px-2.5 text-[13px] text-secondary transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring lg:h-9",
          isActive &&
            "bg-primary-soft font-semibold text-primary-dark hover:bg-primary-soft hover:text-primary-dark",
          compact && "justify-center px-0"
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              className="absolute left-0 h-4 w-[3px] rounded-full bg-focus-ring"
              aria-hidden="true"
            />
          ) : null}
          <Icon
            className="h-4 w-4 shrink-0"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <span className={cn("truncate", compact && "sr-only")}>{label}</span>
        </>
      )}
    </NavLink>
  );

  return compact ? (
    <Tooltip label={label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}
