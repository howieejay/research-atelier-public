import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import { WorkspaceTrashDialog } from "@/components/feature/record-trash";
import { GlobalSearchDialog } from "@/components/layout/global-search";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { Button } from "@/components/ui/button";
import { PomodoroReminders } from "@/features/dashboard/pomodoro-reminders";
import { NoteDialog } from "@/features/notes/note-dialog";
import { useDemoBootstrap } from "@/features/demo/demo-data";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

export function AppShell() {
  const { t, i18n } = useTranslation();
  const { t: plannerT } = useTranslation("planner");
  const [noteOpen, setNoteOpen] = useState(false);
  const noteLauncher = useRef<HTMLButtonElement>(null);
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  useDemoBootstrap();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setCommandOpen]);

  useEffect(() => {
    document.title = `${t("app.name")} · ${t("app.englishName")}`;
  }, [i18n.resolvedLanguage, t]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Sidebar />
      <Topbar />
      <main
        className={cn(
          "app-main isolate min-h-screen pt-[60px] transition-[padding-left] duration-200",
          collapsed ? "lg:pl-[68px]" : "lg:pl-[248px]"
        )}
      >
        <div className="mx-auto w-full max-w-[1680px] px-5 pt-4 pb-[var(--quick-note-clearance)] md:px-7 2xl:px-9">
          <Outlet />
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 flex justify-end border-t border-line bg-canvas pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] pt-2 sm:pointer-events-none sm:left-auto sm:border-0 sm:bg-transparent sm:pt-0">
        <Button
          ref={noteLauncher}
          type="button"
          size="lg"
          aria-haspopup="dialog"
          aria-label={plannerT("quickNotes.new")}
          className="pointer-events-auto min-h-11 rounded-full border-ink bg-ink font-semibold text-canvas shadow-popover hover:border-ink hover:bg-ink/90"
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setNoteOpen(true)}
        >
          {plannerT("quickNotes.heading")}
        </Button>
      </div>
      <NoteDialog
        open={noteOpen}
        showNotesLink
        onClose={() => setNoteOpen(false)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          noteLauncher.current?.focus({ preventScroll: true });
        }}
      />
      <GlobalSearchDialog />
      <WorkspaceTrashDialog />
      <PomodoroReminders />
    </div>
  );
}

