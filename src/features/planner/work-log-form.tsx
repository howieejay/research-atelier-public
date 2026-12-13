import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { AppToast as toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { AppCheckbox } from "@/components/ui/checkbox";
import { AppCombobox } from "@/components/ui/combobox";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { AppTagInput } from "@/components/ui/tag-input";
import {
  AttachmentComposer
} from "@/features/attachments/attachment-composer";
import { uploadPendingAttachments } from "@/features/attachments/attachment-upload";
import {
  workTypes
} from "@/features/attachments/attachment-utils";
import { api } from "@/lib/api";
import type { Project, Task, WorkLog } from "@/lib/types";
import { toIsoDate } from "@/lib/utils";

function createSchema(t: (key: string) => string) {
  return z.object({
    title: z.string().trim().min(1, t("logs.titleRequired")).max(200),
    log_date: z.string().min(1, t("logs.dateRequired")),
    work_type: z.enum([
      "research",
      "experiment",
      "data_processing",
      "programming",
      "paper_reading",
      "writing",
      "meeting",
      "learning",
      "other"
    ]),
    project_id: z.string(),
    duration_minutes: z.string(),
    content: z.string(),
    achievements: z.string(),
    problems: z.string(),
    solutions: z.string(),
    unfinished_items: z.string(),
    next_plan: z.string(),
    tags: z.array(z.string())
  });
}

type LogFormValues = z.infer<ReturnType<typeof createSchema>>;

export function WorkLogFormDialog({
  open,
  onOpenChange,
  log,
  projects,
  tasks,
  defaultDate,
  defaultTaskId
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log?: WorkLog | null;
  projects: Project[];
  tasks: Task[];
  defaultDate?: string;
  defaultTaskId?: string;
}) {
  const { t } = useTranslation(["planner", "common"]);
  const queryClient = useQueryClient();
  const schema = useMemo(() => createSchema(t), [t]);
  const [taskIds, setTaskIds] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingAttachmentIds, setPendingAttachmentIds] = useState<string[]>([]);
  const form = useForm<LogFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "",
      log_date: defaultDate ?? toIsoDate(new Date()),
      work_type: "research",
      project_id: "",
      duration_minutes: "",
      content: "",
      achievements: "",
      problems: "",
      solutions: "",
      unfinished_items: "",
      next_plan: "",
      tags: []
    },
    mode: "onSubmit",
    reValidateMode: "onChange"
  });
  const projectId = form.watch("project_id");
  const workType = form.watch("work_type");
  const logDate = form.watch("log_date");
  const tags = form.watch("tags");

  const linkedAttachments = useQuery({
    queryKey: ["attachments", "work_log", log?.id],
    queryFn: () =>
      api.listAttachments({
        resource_type: "work_log",
        resource_id: log?.id,
        limit: 100
      }),
    enabled: Boolean(open && log?.id)
  });
  void linkedAttachments;

  useEffect(() => {
    if (!open) return;
    form.reset(
      log
        ? {
            title: log.title,
            log_date: log.log_date,
            work_type: log.work_type,
            project_id: log.project_id ?? "",
            duration_minutes: log.duration_minutes?.toString() ?? "",
            content: log.content,
            achievements: log.achievements,
            problems: log.problems,
            solutions: log.solutions,
            unfinished_items: log.unfinished_items,
            next_plan: log.next_plan,
            tags: log.tags
          }
        : {
            title: "",
            log_date: defaultDate ?? toIsoDate(new Date()),
            work_type: "research",
            project_id: "",
            duration_minutes: "",
            content: "",
            achievements: "",
            problems: "",
            solutions: "",
            unfinished_items: "",
            next_plan: "",
            tags: []
          }
    );
    setTaskIds(log?.task_ids ?? (defaultTaskId ? [defaultTaskId] : []));
    setPendingFiles([]);
    setPendingAttachmentIds([]);
  }, [defaultDate, defaultTaskId, form, log, open]);

  const mutation = useMutation({
    mutationFn: async (values: LogFormValues) => {
      const payload = {
        ...values,
        project_id: values.project_id || null,
        duration_minutes: values.duration_minutes
          ? Number(values.duration_minutes)
          : null,
        task_ids: taskIds
      };
      const saved = log
        ? await api.updateWorkLog(log.id, payload)
        : await api.createWorkLog(payload);
      try {
        await uploadPendingAttachments(pendingFiles, {
          resourceType: "work_log",
          resourceId: saved.id,
          projectId: saved.project_id,
          category: "experiment_records",
          stage: "in_progress"
        });
        for (const attachmentId of pendingAttachmentIds) {
          await api.addAttachmentLink(attachmentId, "work_log", saved.id);
        }
        return { saved, attachmentError: false };
      } catch {
        return { saved, attachmentError: true };
      }
    },
    onSuccess: async ({ attachmentError }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-logs"] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["attachments"] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      ]);
      toast.success(log ? t("logs.updated") : t("logs.created"));
      if (attachmentError) toast.warning(t("attachments.uploadFailed"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("logs.saveFailed"))
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={log ? t("logs.editLog") : t("logs.newLog")}
      className="sm:w-[min(94vw,800px)]"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="submit"
            form="work-log-form"
            variant="primary"
            loading={mutation.isPending}
          >
            {log ? t("common:actions.saveChanges") : t("common:actions.create")}
          </Button>
        </>
      }
    >
      <form
        id="work-log-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <Field
          label={t("logs.titleField")}
          htmlFor="work-log-title"
          required
          error={form.formState.errors.title?.message}
          className="sm:col-span-2"
        >
          <Input id="work-log-title" autoFocus placeholder={t("logs.examples.title")} {...form.register("title")} />
        </Field>
        <Field label={t("logs.date")} htmlFor="work-log-date">
          <AppDatePicker
            id="work-log-date"
            value={logDate}
            onChange={(value) =>
              form.setValue("log_date", value, { shouldDirty: true })
            }
          />
        </Field>
        <Field label={t("logs.workType")} htmlFor="work-log-type">
          <AppSelect
            id="work-log-type"
            value={workType}
            onValueChange={(value) =>
              form.setValue(
                "work_type",
                value as LogFormValues["work_type"],
                { shouldDirty: true }
              )
            }
            options={workTypes.map((type) => ({
              value: type,
              label: t(`workTypes.${type}`)
            }))}
          />
        </Field>
        <Field label={t("logs.project")} htmlFor="work-log-project">
          <AppCombobox
            id="work-log-project"
            value={projectId || "__none__"}
            onValueChange={(value) =>
              form.setValue("project_id", value === "__none__" ? "" : value, {
                shouldDirty: true
              })
            }
            options={[
              { value: "__none__", label: t("common:common.noProject") },
              ...projects.map((project) => ({
                value: project.id,
                label: project.name
              }))
            ]}
          />
        </Field>
        <Field
          label={t("logs.duration")}
          htmlFor="work-log-duration"
        >
          <Input
            id="work-log-duration"
            placeholder={t("logs.examples.duration")}
            type="number"
            min={0}
            max={10080}
            {...form.register("duration_minutes")}
          />
        </Field>
        <Field
          label={t("logs.content")}
          htmlFor="work-log-content"
          className="sm:col-span-2"
        >
          <Textarea
            id="work-log-content"
            placeholder={t("logs.examples.content")}
            className="min-h-28"
            {...form.register("content")}
          />
        </Field>
        <Field label={t("logs.achievements")} htmlFor="work-log-achievements">
          <Textarea
            id="work-log-achievements"
            placeholder={t("logs.examples.achievements")}
            className="min-h-20"
            {...form.register("achievements")}
          />
        </Field>
        <Field label={t("logs.problems")} htmlFor="work-log-problems">
          <Textarea
            id="work-log-problems"
            placeholder={t("logs.examples.problems")}
            className="min-h-20"
            {...form.register("problems")}
          />
        </Field>
        <Field label={t("logs.solutions")} htmlFor="work-log-solutions">
          <Textarea
            id="work-log-solutions"
            placeholder={t("logs.examples.solutions")}
            className="min-h-20"
            {...form.register("solutions")}
          />
        </Field>
        <Field label={t("logs.unfinished")} htmlFor="work-log-unfinished">
          <Textarea
            id="work-log-unfinished"
            placeholder={t("logs.examples.unfinished")}
            className="min-h-20"
            {...form.register("unfinished_items")}
          />
        </Field>
        <Field
          label={t("logs.nextPlan")}
          htmlFor="work-log-next"
          className="sm:col-span-2"
        >
          <Textarea
            id="work-log-next"
            placeholder={t("logs.examples.nextPlan")}
            className="min-h-20"
            {...form.register("next_plan")}
          />
        </Field>
        <Field
          label={t("logs.tags")}
          htmlFor="work-log-tags"
          className="sm:col-span-2"
        >
          <AppTagInput
            id="work-log-tags"
            placeholder={t("logs.examples.tags")}
            value={tags}
            onValueChange={(value) =>
              form.setValue("tags", value, { shouldDirty: true })
            }
          />
        </Field>
        <div className="sm:col-span-2">
          <h3 className="mb-2 text-sm font-semibold text-ink">
            {t("logs.linkedTasks")}
          </h3>
          {tasks.length ? (
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-line bg-sidebar/35 p-2">
              {tasks.map((task) => (
                <label
                  key={task.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-ink hover:bg-surface-hover"
                >
                  <AppCheckbox
                    checked={taskIds.includes(task.id)}
                    onCheckedChange={(checked) =>
                      setTaskIds((current) =>
                        checked
                          ? [...current, task.id]
                          : current.filter((id) => id !== task.id)
                      )
                    }
                    ariaLabel={task.title}
                  />
                  <span className="min-w-0 flex-1 break-words">{task.title}</span>
                  <span className="max-w-[40%] truncate text-xs text-secondary">
                    {task.project_name || t("common:common.noProject")}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-[13px] leading-5 text-secondary">{t("weekly.noTasksToLink")}</p>
          )}
        </div>
        <div className="sm:col-span-2">
          <AttachmentComposer
            resourceType="work_log"
            resourceId={log?.id}
            projectId={projectId}
            pendingFiles={log ? undefined : pendingFiles}
            onPendingFilesChange={log ? undefined : setPendingFiles}
            pendingAttachmentIds={log ? undefined : pendingAttachmentIds}
            onPendingAttachmentIdsChange={
              log ? undefined : setPendingAttachmentIds
            }
          />
        </div>
      </form>
    </Dialog>
  );
}
