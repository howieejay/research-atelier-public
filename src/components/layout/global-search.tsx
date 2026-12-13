import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Database,
  FileText,
  FlaskConical,
  FolderKanban,
  ListTodo,
  LoaderCircle,
  NotebookPen,
  Plus,
  Settings2,
  Trash2
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/ui/dialog";
import { AppSearchInput } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TaskDeleteDialog } from "@/features/tasks/task-actions";
import { useTrashTask } from "@/features/tasks/task-action-hooks";
import { api } from "@/lib/api";
import type { SearchResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

const resultIcons: Record<SearchResult["type"], LucideIcon> = {
  project: FolderKanban,
  task: ListTodo,
  work_log: NotebookPen,
  attachment: FileText,
  literature: BookOpen,
  dataset: Database,
  experiment: FlaskConical,
  note: NotebookPen
};

interface PaletteItem {
  id: string;
  label: string;
  keywords?: string;
  href: string;
  icon: LucideIcon;
  group: string;
  taskId?: string;
}

export function GlobalSearchDialog() {
  const { t } = useTranslation();
  const open = useUiStore((state) => state.commandOpen);
  const setOpen = useUiStore((state) => state.setCommandOpen);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query.trim());
  const navigate = useNavigate();
  const trashMutation = useTrashTask(() => setDeleteTarget(null));

  const searchQuery = useQuery({
    queryKey: ["search", deferredQuery],
    queryFn: () => api.search(deferredQuery),
    enabled: deferredQuery.length >= 2
  });

  const actions = useMemo<PaletteItem[]>(
    () => [
      {
        id: "action-new-project",
        label: t("search.commands.newProject"),
        keywords: t("search.commands.newProjectHint"),
        href: "/projects?new=1",
        icon: Plus,
        group: t("search.groups.commands")
      },
      {
        id: "action-new-task",
        label: t("search.commands.newTask"),
        keywords: t("search.commands.newTaskHint"),
        href: "/tasks?new=1",
        icon: ListTodo,
        group: t("search.groups.commands")
      },
      {
        id: "action-projects",
        label: t("search.commands.openProjects"),
        keywords: t("search.commands.openProjectsHint"),
        href: "/projects",
        icon: FolderKanban,
        group: t("search.groups.navigation")
      },
      {
        id: "action-tasks",
        label: t("search.commands.openTasks"),
        keywords: t("search.commands.openTasksHint"),
        href: "/tasks",
        icon: ListTodo,
        group: t("search.groups.navigation")
      },
      {
        id: "action-calendar",
        label: t("search.commands.openCalendar"),
        keywords: t("search.commands.openCalendarHint"),
        href: "/calendar",
        icon: CalendarDays,
        group: t("search.groups.navigation")
      },
      {
        id: "action-planner",
        label: t("search.commands.openPlanner"),
        keywords: t("search.commands.openPlannerHint"),
        href: "/planner/daily",
        icon: CalendarDays,
        group: t("search.groups.navigation")
      },
      {
        id: "action-attachments",
        label: t("search.commands.openAttachments"),
        keywords: t("search.commands.openAttachmentsHint"),
        href: "/attachments",
        icon: FileText,
        group: t("search.groups.navigation")
      },
      {
        id: "action-settings",
        label: t("search.commands.openSettings"),
        keywords: t("search.commands.openSettingsHint"),
        href: "/settings/general",
        icon: Settings2,
        group: t("search.groups.navigation")
      }
    ],
    [t]
  );

  const matchingActions = useMemo(() => {
    const normalized = deferredQuery.toLocaleLowerCase();
    if (!normalized) return actions.filter((action) => action.group === t("search.groups.commands"));
    return actions.filter((action) =>
      `${action.label} ${action.keywords ?? ""}`.toLocaleLowerCase().includes(normalized)
    );
  }, [actions, deferredQuery, t]);

  const resultItems = useMemo<PaletteItem[]>(
    () =>
      (searchQuery.data?.items ?? []).map((result) => ({
        id: `result-${result.type}-${result.id}`,
        label: result.title,
        href: result.href,
        icon: resultIcons[result.type],
        group: t(`search.types.${result.type}`),
        taskId: result.type === "task" ? result.id : undefined
      })),
    [searchQuery.data?.items, t]
  );

  const items = useMemo(
    () => [...matchingActions, ...resultItems],
    [matchingActions, resultItems]
  );
  const groupedItems = useMemo(() => {
    const groups = new Map<string, PaletteItem[]>();
    for (const item of items) {
      groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
    }
    return [...groups.entries()];
  }, [items]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveId("");
      return;
    }
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setActiveId((current) =>
      items.some((item) => item.id === current) ? current : (items[0]?.id ?? "")
    );
  }, [items]);

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  const runItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    navigate(item.href);
    setOpen(false);
  };

  const move = (direction: 1 | -1) => {
    if (!items.length) return;
    const currentIndex = items.findIndex((item) => item.id === activeId);
    const startIndex = currentIndex < 0 ? 0 : currentIndex;
    const nextIndex = (startIndex + direction + items.length) % items.length;
    setActiveId(items[nextIndex]!.id);
  };

  return (
    <>
      <Dialog
      open={open}
      onOpenChange={setOpen}
      title={t("search.title")}
      hideHeader
      className="max-h-[76dvh] w-[min(94vw,720px)]"
      bodyClassName="p-0"
    >
      <div className="border-b border-line p-2">
        <AppSearchInput
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery("")}
          className="min-h-11 border-transparent bg-transparent pl-10 pr-11 text-base shadow-none hover:border-transparent focus:bg-surface-hover focus:ring-0"
          placeholder={t("search.placeholder")}
          aria-label={t("search.placeholder")}
          role="combobox"
          aria-expanded="true"
          aria-controls="command-palette-list"
          aria-activedescendant={activeId || undefined}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              move(1);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              move(-1);
            } else if (event.key === "Enter") {
              event.preventDefault();
              runItem(items.find((item) => item.id === activeId));
            } else if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
            }
          }}
        />
      </div>

      <div id="command-palette-list" role="listbox" className="p-2">
        {deferredQuery.length >= 2 && searchQuery.isLoading ? (
          <div role="status" className="flex min-h-10 items-center gap-2 px-3 text-sm text-secondary">
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {t("search.searching")}
          </div>
        ) : searchQuery.isError ? (
          <div role="alert" className="m-2 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-sm text-danger">
            {t("search.unavailable")}
          </div>
        ) : null}

        {groupedItems.length ? (
          <div className="space-y-2">
            {groupedItems.map(([group, groupItems]) => (
              <section key={group} role="group" aria-label={group}>
                <h2 className="px-2.5 py-1 text-xs font-semibold text-secondary">
                  {group}
                </h2>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeId === item.id;
                    const taskId = item.taskId;
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "flex items-center rounded-lg transition-colors",
                          active
                            ? "bg-surface-selected"
                            : "hover:bg-surface-hover"
                        )}
                        onMouseEnter={() => setActiveId(item.id)}
                      >
                        <button
                          id={item.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => runItem(item)}
                          className={cn(
                            "flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
                            active
                              ? "text-primary"
                              : "text-ink"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center",
                              active ? "text-primary" : "text-secondary"
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1 break-words text-base font-medium leading-5">
                            {item.label}
                          </span>
                          <ArrowRight
                            className={cn(
                              "h-3.5 w-3.5 text-muted transition-opacity",
                              active ? "opacity-100" : "opacity-0"
                            )}
                            aria-hidden="true"
                          />
                        </button>
                        {taskId ? (
                          <Button
                            type="button"
                            variant="icon"
                            className="mr-1.5 h-8 w-8 shrink-0 text-muted hover:text-danger"
                            aria-label={t("tasks:menu.delete")}
                            onClick={() => {
                              setDeleteTarget({ id: taskId, title: item.label });
                              setOpen(false);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : !searchQuery.isLoading && !searchQuery.isError ? (
          <div className="flex min-h-24 items-center justify-center px-3 text-center">
            <p className="text-sm font-medium text-secondary">
              {deferredQuery.length < 2
                ? t("search.hint")
                : t("search.noResults")}
            </p>
          </div>
        ) : null}
      </div>

      <div className="hidden border-t border-line bg-sidebar/45 px-3 py-2 text-xs text-secondary sm:block">
        {t("search.keyboardHint")}
      </div>
      </Dialog>
      <TaskDeleteDialog
        task={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteTarget(null)}
        loading={trashMutation.isPending}
        onConfirm={() =>
          deleteTarget && trashMutation.mutate(deleteTarget.id)
        }
      />
    </>
  );
}

export const AppCommandPalette = GlobalSearchDialog;
