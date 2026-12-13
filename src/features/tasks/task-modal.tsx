import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { AppToast as toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { AppTagInput } from "@/components/ui/tag-input";
import { AppTimePicker } from "@/components/ui/time-picker";
import {
  AttachmentComposer
} from "@/features/attachments/attachment-composer";
import { uploadPendingAttachments } from "@/features/attachments/attachment-upload";
import { api } from "@/lib/api";
import type { Project, Task } from "@/lib/types";

function createTaskSchema(t: (key: string) => string) {
  return z
    .object({
    title: z.string().trim().min(1, t("form.titleRequired")).max(200),
    description: z.string().max(5000),
    project_id: z.string(),
    status: z.enum(["todo", "in_progress", "completed", "cancelled"]),
    priority: z.enum(["low", "medium", "high", "urgent"]),
    start_date: z.string(),
    due_date: z.string(),
    start_time: z.string(),
    end_time: z.string(),
    planned_minutes: z.string(),
    actual_minutes: z.string(),
    tags: z.array(z.string()).max(20)
  })
    .refine(
    (values) =>
      !values.start_date || !values.due_date || values.due_date >= values.start_date,
    {
      message: t("form.dateInvalid"),
      path: ["due_date"]
    }
    )
    .refine(
      (values) =>
        !values.start_time || !values.end_time || values.end_time >= values.start_time,
      {
        message: t("form.timeInvalid"),
        path: ["end_time"]
      }
    );
}

type TaskFormValues = z.infer<ReturnType<typeof createTaskSchema>>;

export function TaskModal({
  open,
  onOpenChange,
  task,
  projects,
  defaultProjectId,
  defaultDueDate
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  projects: Project[];
  defaultProjectId?: string;
  defaultDueDate?: string;
}) {
  const { t } = useTranslation(["tasks", "common"]);
  const queryClient = useQueryClient();
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingAttachmentIds, setPendingAttachmentIds] = useState<string[]>([]);
  const taskSchema = useMemo(() => createTaskSchema(t), [t]);
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: "",
      description: "",
      project_id: defaultProjectId ?? "",
      status: "todo",
      priority: "medium",
      start_date: "",
      due_date: defaultDueDate ?? "",
      start_time: "",
      end_time: "",
      planned_minutes: "",
      actual_minutes: "",
      tags: []
    },
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true
  });
  const projectId = form.watch("project_id");
  const description = form.watch("description");
  const status = form.watch("status");
  const priority = form.watch("priority");
  const startDate = form.watch("start_date");
  const dueDate = form.watch("due_date");
  const tags = form.watch("tags");

  useEffect(() => {
    if (!open) return;
    form.reset(
      task
        ? {
            title: task.title,
            description: task.description,
            project_id: task.project_id ?? "",
            status: task.status,
            priority: task.priority,
            start_date: task.start_date ?? "",
            due_date: task.due_date ?? "",
            start_time: task.start_time ?? "",
            end_time: task.end_time ?? "",
            planned_minutes: task.planned_minutes?.toString() ?? "",
            actual_minutes: task.actual_minutes?.toString() ?? "",
            tags: task.tags
          }
        : {
            title: "",
            description: "",
            project_id: defaultProjectId ?? "",
            status: "todo",
            priority: "medium",
            start_date: "",
            due_date: defaultDueDate ?? "",
            start_time: "",
            end_time: "",
            planned_minutes: "",
            actual_minutes: "",
            tags: []
          }
    );
    setPendingFiles([]);
    setPendingAttachmentIds([]);
  }, [defaultDueDate, defaultProjectId, form, open, task]);

  const mutation = useMutation({
    mutationFn: async (values: TaskFormValues) => {
      const payload = {
        ...values,
        project_id: values.project_id || null,
        start_date: values.start_date || null,
        due_date: values.due_date || null,
        start_time: values.start_time || null,
        end_time: values.end_time || null,
        tags: values.tags,
        planned_minutes: values.planned_minutes
          ? Number(values.planned_minutes)
          : null,
        actual_minutes: values.actual_minutes
          ? Number(values.actual_minutes)
          : null
      };
      const saved = task
        ? await api.updateTask(task.id, payload)
        : await api.createTask(payload);
      try {
        await uploadPendingAttachments(pendingFiles, {
          resourceType: "task",
          resourceId: saved.id,
          projectId: saved.project_id,
          category: "research_materials",
          stage: "in_progress"
        });
        for (const attachmentId of pendingAttachmentIds) {
          await api.addAttachmentLink(attachmentId, "task", saved.id);
        }
        return { saved, attachmentError: false };
      } catch {
        return { saved, attachmentError: true };
      }
    },
    onSuccess: async ({ attachmentError }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["attachments"] }),
        queryClient.invalidateQueries({ queryKey: ["project"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] })
      ]);
      toast.success(task ? t("tasks:toast.updated") : t("tasks:toast.created"));
      if (attachmentError) {
        toast.warning(t("planner:attachments.uploadFailed"));
      }
      onOpenChange(false);
    },
    onError: () => {
      toast.error(t("tasks:toast.saveFailed"));
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={task ? t("tasks:form.editTitle") : t("tasks:form.createTitle")}
      className="sm:w-[min(92vw,640px)]"
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="submit"
            form="task-form"
            variant="primary"
            loading={mutation.isPending}
          >
            {task ? t("tasks:form.save") : t("tasks:form.create")}
          </Button>
        </>
      }
    >
      <form
        id="task-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <Field
          label={t("tasks:form.title")}
          htmlFor="task-title"
          required
          error={form.formState.errors.title?.message}
          className="sm:col-span-2"
        >
          <Input
            id="task-title"
            autoFocus
            placeholder={t("tasks:form.titlePlaceholder")}
            invalid={Boolean(form.formState.errors.title)}
            {...form.register("title")}
          />
        </Field>
        <Field
          label={t("tasks:form.descriptionLabel")}
          htmlFor="task-description"
          error={form.formState.errors.description?.message}
          className="sm:col-span-2"
        >
          <Textarea
            id="task-description"
            className="min-h-20"
            value={description}
            onChange={(event) =>
              form.setValue("description", event.target.value, {
                shouldDirty: true
              })
            }
            maxLength={5000}
            showCount
            placeholder={t("tasks:form.descriptionPlaceholder")}
            invalid={Boolean(form.formState.errors.description)}
          />
        </Field>
        <Field
          label={t("tasks:form.project")}
          htmlFor="task-project"
          error={form.formState.errors.project_id?.message}
        >
          <AppCombobox
            id="task-project"
            value={projectId || "__none__"}
            onValueChange={(value) =>
              form.setValue("project_id", value === "__none__" ? "" : value, {
                shouldDirty: true
              })
            }
            placeholder={t("tasks:form.noProject")}
            invalid={Boolean(form.formState.errors.project_id)}
            options={[
              { value: "__none__", label: t("tasks:form.noProject") },
              ...projects.map((project) => ({
                value: project.id,
                label: project.name,
                description: project.category ?? undefined
              }))
            ]}
          />
        </Field>
        <Field
          label={t("tasks:form.status")}
          htmlFor="task-status"
          error={form.formState.errors.status?.message}
        >
          <AppSelect
            id="task-status"
            value={status}
            onValueChange={(value) =>
              form.setValue("status", value as TaskFormValues["status"], {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.status)}
            options={[
              { value: "todo", label: t("common:status.task.todo") },
              { value: "in_progress", label: t("common:status.task.in_progress") },
              { value: "completed", label: t("common:status.task.completed") },
              { value: "cancelled", label: t("common:status.task.cancelled") }
            ]}
          />
        </Field>
        <Field
          label={t("tasks:form.priority")}
          htmlFor="task-priority"
          error={form.formState.errors.priority?.message}
        >
          <AppSelect
            id="task-priority"
            value={priority}
            onValueChange={(value) =>
              form.setValue("priority", value as TaskFormValues["priority"], {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.priority)}
            options={[
              { value: "low", label: t("common:status.priority.low") },
              { value: "medium", label: t("common:status.priority.medium") },
              { value: "high", label: t("common:status.priority.high") }
                  ,
                  { value: "urgent", label: t("common:status.priority.urgent") }
            ]}
          />
        </Field>
        <Field
          label={t("tasks:form.tags")}
          htmlFor="task-tags"
          hint={t("tasks:form.tagsHint")}
          error={form.formState.errors.tags?.message}
        >
          <AppTagInput
            id="task-tags"
            value={tags}
            onValueChange={(value) =>
              form.setValue("tags", value, { shouldDirty: true })
            }
            placeholder={t("tasks:form.tagsPlaceholder")}
            invalid={Boolean(form.formState.errors.tags)}
          />
        </Field>
        <Field
          label={t("tasks:form.startDate")}
          htmlFor="task-start"
          error={form.formState.errors.start_date?.message}
        >
          <AppDatePicker
            id="task-start"
            value={startDate}
            max={dueDate || undefined}
            onChange={(value) =>
              form.setValue("start_date", value, {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.start_date)}
          />
        </Field>
        <Field
          label={t("tasks:form.dueDate")}
          htmlFor="task-due"
          error={form.formState.errors.due_date?.message}
        >
          <AppDatePicker
            id="task-due"
            value={dueDate}
            min={startDate || undefined}
            onChange={(value) =>
              form.setValue("due_date", value, {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.due_date)}
          />
        </Field>
        <Controller
          name="start_time"
          control={form.control}
          render={({ field }) => (
            <Field label={t("common:controls.startTime")} htmlFor="task-start-time">
              <AppTimePicker id="task-start-time" label={t("common:controls.startTime")} {...field} />
            </Field>
          )}
        />
        <Controller
          name="end_time"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field
              label={t("common:controls.endTime")}
              htmlFor="task-end-time"
              error={fieldState.error?.message}
            >
              <AppTimePicker
                id="task-end-time"
                label={t("common:controls.endTime")}
                invalid={fieldState.invalid}
                {...field}
              />
            </Field>
          )}
        />
        <Field
          label={t("tasks:form.plannedMinutes")}
          htmlFor="task-planned-minutes"
        >
          <Input
            id="task-planned-minutes"
            type="number"
            min={0}
            max={10080}
            placeholder="90"
            {...form.register("planned_minutes")}
          />
        </Field>
        <Field
          label={t("tasks:form.actualMinutes")}
          htmlFor="task-actual-minutes"
        >
          <Input
            id="task-actual-minutes"
            type="number"
            min={0}
            {...form.register("actual_minutes")}
          />
        </Field>
        <div className="sm:col-span-2">
          <AttachmentComposer
            resourceType="task"
            resourceId={task?.id}
            projectId={projectId || defaultProjectId}
            pendingFiles={task ? undefined : pendingFiles}
            onPendingFilesChange={task ? undefined : setPendingFiles}
            pendingAttachmentIds={task ? undefined : pendingAttachmentIds}
            onPendingAttachmentIdsChange={
              task ? undefined : setPendingAttachmentIds
            }
          />
        </div>
      </form>
    </Dialog>
  );
}

