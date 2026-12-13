import { useState, type DragEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppToast as toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { TaskOrderUpdate, TaskStatus } from "@/lib/types";

const taskDragType = "text/research-atelier-task";

export function useTaskOrder() {
  const { t } = useTranslation("tasks");
  const queryClient = useQueryClient();
  const [highlight, setHighlight] = useState<{
    id: string;
    placement: TaskOrderUpdate["placement"];
  } | null>(null);
  const mutation = useMutation({
    mutationFn: ({ id, order }: { id: string; order: TaskOrderUpdate }) =>
      api.reorderTask(id, order),
    onSuccess: async () => {
      await Promise.all(
        ["tasks", "planner", "dashboard", "projects", "project"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] })
        )
      );
    },
    onError: () => toast.error(t("toast.moveFailed"))
  });

  const canDrop = (event: DragEvent) => event.dataTransfer.types.includes(taskDragType);
  const move = (id: string, order: TaskOrderUpdate) => {
    if (!mutation.isPending && id !== order.target_id) mutation.mutate({ id, order });
  };
  const drop = (event: DragEvent, order: TaskOrderUpdate) => {
    if (!canDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setHighlight(null);
    const id = event.dataTransfer.getData(taskDragType);
    if (id) move(id, order);
  };
  const row = (id: string, status?: TaskStatus) => {
    const placement = (event: DragEvent<HTMLElement>) => {
      const bounds = event.currentTarget.getBoundingClientRect();
      return event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    };
    return {
      "data-task-insert": highlight?.id === id ? highlight.placement : undefined,
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.setData(taskDragType, id);
        event.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => setHighlight(null),
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!canDrop(event)) return;
        event.preventDefault();
        event.stopPropagation();
        const next = placement(event);
        setHighlight((current) =>
          current?.id === id && current.placement === next ? current : { id, placement: next }
        );
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        setHighlight((current) => current?.id === id ? null : current);
      },
      onDrop: (event: DragEvent<HTMLElement>) =>
        drop(event, { target_id: id, placement: placement(event), status })
    };
  };

  return { row, drop, move, canDrop, busy: mutation.isPending };
}
