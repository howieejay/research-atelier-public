import {
  Archive,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Trash2
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown";
import type { Task } from "@/lib/types";

export interface TaskMenuActions {
  scope: "active" | "archived";
  onEdit: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onArchive: (task: Task) => void;
  onDelete: (task: Task) => void;
  onRestoreArchive: (task: Task) => void;
}

export function TaskActionMenu({
  task,
  scope,
  onEdit,
  onToggleComplete,
  onArchive,
  onDelete,
  onRestoreArchive
}: TaskMenuActions & { task: Task }) {
  const { t } = useTranslation(["tasks", "common"]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="icon"
          className="h-8 w-8"
          aria-label={t("tasks:page.taskActions", { title: task.title })}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="text-sm [&_[role=menuitem]]:min-h-9">
        {scope === "active" ? (
          <>
            <DropdownMenuItem onSelect={() => onEdit(task)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t("common:actions.edit")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onToggleComplete(task)}>
              {task.status === "completed" ? (
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              {t(
                task.status === "completed"
                  ? "tasks:menu.markIncomplete"
                  : "tasks:menu.markComplete"
              )}
            </DropdownMenuItem>
          </>
        ) : null}
        {scope === "archived" || task.archived_at ? (
          <DropdownMenuItem onSelect={() => onRestoreArchive(task)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t("tasks:menu.restoreFromArchive")}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => onArchive(task)}>
            <Archive className="h-4 w-4" aria-hidden="true" />
            {t("tasks:menu.archive")}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => onDelete(task)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t("tasks:menu.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TaskDeleteDialog({
  task,
  open,
  onOpenChange,
  loading,
  onConfirm
}: {
  task: Pick<Task, "id" | "title"> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation("tasks");
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("delete.title")}
      description={t("delete.description", {
        title: task?.title ?? t("page.taskColumn")
      })}
      confirmLabel={t("delete.confirm")}
      className="w-[min(92vw,360px)] sm:w-[min(92vw,360px)]"
      destructive
      loading={loading}
      onConfirm={onConfirm}
    />
  );
}
