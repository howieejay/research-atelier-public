import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/ui/popover";
import type { useTaskOrder } from "@/features/tasks/use-task-order";
import type { Task } from "@/lib/types";

export function TaskOrderHandle({
  task,
  tasks,
  ordering
}: {
  task: Task;
  tasks: Task[];
  ordering: ReturnType<typeof useTaskOrder>;
}) {
  const { t } = useTranslation("tasks");
  const [open, setOpen] = useState(false);
  const index = tasks.findIndex((item) => item.id === task.id);
  const previous = tasks[index - 1];
  const next = tasks[index + 1];

  return (
    <AppPopover open={open} onOpenChange={setOpen}>
      <AppPopoverTrigger asChild>
        <Button
          variant="icon"
          size="sm"
          draggable={!ordering.busy}
          aria-label={t("page.reorder", { title: task.title })}
          className="h-8 w-8 cursor-grab active:cursor-grabbing"
          disabled={ordering.busy}
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </Button>
      </AppPopoverTrigger>
      <AppPopoverContent align="end" className="grid gap-0.5 p-1">
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          disabled={!previous}
          onClick={() => {
            if (!previous) return;
            setOpen(false);
            ordering.move(task.id, { target_id: previous.id, placement: "before" });
          }}
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
          {t("page.moveUp")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          disabled={!next}
          onClick={() => {
            if (!next) return;
            setOpen(false);
            ordering.move(task.id, { target_id: next.id, placement: "after" });
          }}
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
          {t("page.moveDown")}
        </Button>
      </AppPopoverContent>
    </AppPopover>
  );
}
