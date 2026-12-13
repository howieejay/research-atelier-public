import { Badge } from "@/components/ui/badge";
import type { Project, TaskPriority, TaskStatus } from "@/lib/types";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const projectTone = {
  planning: "blue",
  active: "mint",
  on_hold: "cream",
  completed: "purple",
  archived: "gray"
} as const;

const taskTone = {
  todo: "gray",
  in_progress: "blue",
  completed: "mint",
  cancelled: "red"
} as const;

const priorityTone = {
  low: "gray",
  medium: "cream",
  high: "pink",
  urgent: "red"
} as const;

export function ArchivedBadge({ className }: { className?: string }) {
  const { t } = useTranslation("common");
  return <Badge tone="gray" className={cn("h-7 whitespace-nowrap text-[13px]", className)}>{t("status.project.archived")}</Badge>;
}

export function ProjectStatusBadge({ project }: { project: Pick<Project, "status" | "archive_previous_status"> }) {
  const { t } = useTranslation("common");
  const { status, archive_previous_status } = project;
  if (status === "archived" && archive_previous_status === "completed") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <Badge tone={projectTone.completed} className="h-7 whitespace-nowrap text-[13px]">{t("status.project.completed")}</Badge>
        <ArchivedBadge />
      </span>
    );
  }
  return <Badge tone={projectTone[status]} className="h-7 whitespace-nowrap text-[13px]">{t(`status.project.${status}`)}</Badge>;
}

export function TaskStatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  const { t } = useTranslation();
  return <Badge tone={taskTone[status]} className={className}>{t(`status.task.${status}`)}</Badge>;
}

export function PriorityBadge({
  priority,
  className
}: {
  priority: TaskPriority;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Badge tone={priorityTone[priority]} className={cn(className)}>
      {t(`status.priority.${priority}`)}
    </Badge>
  );
}

