import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { AppToast as toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { AppDatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import {
  AttachmentComposer
} from "@/features/attachments/attachment-composer";
import { uploadPendingAttachments } from "@/features/attachments/attachment-upload";
import { ProjectColorPicker } from "@/features/projects/project-color-picker";
import { DEFAULT_PROJECT_COLOR } from "@/features/projects/project-colors";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";

function createProjectSchema(t: (key: string) => string) {
  return z
    .object({
    name: z.string().trim().min(1, t("form.nameRequired")).max(160),
    description: z.string().max(5000),
    category: z.string().max(80),
    status: z.enum(["planning", "active", "on_hold", "completed", "archived"]),
    start_date: z.string(),
    deadline: z.string(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, t("form.colorInvalid")),
    progress: z.coerce.number().min(0).max(100)
  })
  .refine(
    (values) =>
      !values.start_date ||
      !values.deadline ||
      values.deadline >= values.start_date,
    {
      message: t("form.dateInvalid"),
      path: ["deadline"]
    }
    );
}

type ProjectFormValues = z.infer<ReturnType<typeof createProjectSchema>>;

const defaults: ProjectFormValues = {
  name: "",
  description: "",
  category: "",
  status: "planning",
  start_date: "",
  deadline: "",
  color: DEFAULT_PROJECT_COLOR,
  progress: 0
};

export function ProjectModal({
  open,
  onOpenChange,
  project
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const queryClient = useQueryClient();
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingAttachmentIds, setPendingAttachmentIds] = useState<string[]>([]);
  const projectSchema = useMemo(() => createProjectSchema(t), [t]);
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: defaults,
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true
  });
  const status = form.watch("status");
  const description = form.watch("description");
  const startDate = form.watch("start_date");
  const deadline = form.watch("deadline");

  useEffect(() => {
    if (!open) return;
    form.reset(
      project
        ? {
            name: project.name,
            description: project.description,
            category: project.category ?? "",
            status: project.status,
            start_date: project.start_date ?? "",
            deadline: project.deadline ?? "",
            color: project.color,
            progress: project.progress
          }
        : defaults
    );
    setPendingFiles([]);
    setPendingAttachmentIds([]);
  }, [form, open, project]);

  const mutation = useMutation({
    mutationFn: async (values: ProjectFormValues) => {
      const payload = {
        ...values,
        category: values.category || null,
        start_date: values.start_date || null,
        deadline: values.deadline || null
      };
      const saved = project
        ? await api.updateProject(project.id, payload)
        : await api.createProject(payload);
      try {
        await uploadPendingAttachments(pendingFiles, {
          resourceType: "project",
          resourceId: saved.id,
          projectId: saved.id,
          category: "research_materials",
          stage: "initial"
        });
        for (const attachmentId of pendingAttachmentIds) {
          await api.addAttachmentLink(attachmentId, "project", saved.id);
        }
        return { saved, attachmentError: false };
      } catch {
        return { saved, attachmentError: true };
      }
    },
    onSuccess: async ({ saved, attachmentError }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["project", saved.id] }),
        queryClient.invalidateQueries({ queryKey: ["planner"] }),
        queryClient.invalidateQueries({ queryKey: ["attachments"] }),
        queryClient.invalidateQueries({ queryKey: ["operation-logs"] })
      ]);
      toast.success(
        project ? t("projects:toast.updated") : t("projects:toast.created")
      );
      if (attachmentError) toast.warning(t("planner:attachments.uploadFailed"));
      onOpenChange(false);
    },
    onError: () => {
      toast.error(t("projects:toast.saveFailed"));
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={project ? t("projects:form.editTitle") : t("projects:form.createTitle")}
      className="sm:w-[min(92vw,640px)]"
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
            form="project-form"
            variant="primary"
            loading={mutation.isPending}
          >
            {project ? t("projects:form.save") : t("projects:form.create")}
          </Button>
        </>
      }
    >
      <form
        id="project-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <Field
          label={t("projects:form.name")}
          htmlFor="project-name"
          required
          error={form.formState.errors.name?.message}
          className="sm:col-span-2"
        >
          <Input
            id="project-name"
            autoFocus
            placeholder={t("projects:form.namePlaceholder")}
            invalid={Boolean(form.formState.errors.name)}
            {...form.register("name")}
          />
        </Field>
        <Field
          label={t("projects:form.descriptionLabel")}
          htmlFor="project-description"
          error={form.formState.errors.description?.message}
          className="sm:col-span-2"
        >
          <Textarea
            id="project-description"
            placeholder={t("projects:form.descriptionPlaceholder")}
            className="min-h-20"
            value={description}
            onChange={(event) =>
              form.setValue("description", event.target.value, {
                shouldDirty: true
              })
            }
            maxLength={5000}
            showCount
            invalid={Boolean(form.formState.errors.description)}
          />
        </Field>
        <Field
          label={t("projects:form.category")}
          htmlFor="project-category"
          error={form.formState.errors.category?.message}
        >
          <Input
            id="project-category"
            placeholder={t("projects:form.categoryPlaceholder")}
            invalid={Boolean(form.formState.errors.category)}
            {...form.register("category")}
          />
        </Field>
        <Field
          label={t("projects:form.status")}
          htmlFor="project-status"
          error={form.formState.errors.status?.message}
        >
          <AppSelect
            id="project-status"
            value={status}
            onValueChange={(value) =>
              form.setValue("status", value as ProjectFormValues["status"], {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.status)}
            options={[
              { value: "planning", label: t("common:status.project.planning") },
              { value: "active", label: t("common:status.project.active") },
              { value: "on_hold", label: t("common:status.project.on_hold") },
              { value: "completed", label: t("common:status.project.completed") }
            ]}
          />
        </Field>
        <Field
          label={t("projects:form.startDate")}
          htmlFor="project-start"
          error={form.formState.errors.start_date?.message}
        >
          <AppDatePicker
            id="project-start"
            value={startDate}
            max={deadline || undefined}
            onChange={(value) =>
              form.setValue("start_date", value, {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.start_date)}
          />
        </Field>
        <Field
          label={t("projects:form.deadline")}
          htmlFor="project-deadline"
          error={form.formState.errors.deadline?.message}
        >
          <AppDatePicker
            id="project-deadline"
            value={deadline}
            min={startDate || undefined}
            onChange={(value) =>
              form.setValue("deadline", value, {
                shouldDirty: true
              })
            }
            invalid={Boolean(form.formState.errors.deadline)}
          />
        </Field>
        <Field
          label={t("projects:form.progress")}
          htmlFor="project-progress"
          hint={t("projects:form.progressHint")}
          error={form.formState.errors.progress?.message}
        >
          <Input
            id="project-progress"
            type="number"
            min={0}
            max={100}
            invalid={Boolean(form.formState.errors.progress)}
            {...form.register("progress", { valueAsNumber: true })}
          />
        </Field>
        <Controller
          name="color"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field label={t("projects:form.color")} htmlFor="project-color" error={fieldState.error?.message}>
              <ProjectColorPicker id="project-color" {...field} />
            </Field>
          )}
        />
        <div className="sm:col-span-2">
          <AttachmentComposer
            resourceType="project"
            resourceId={project?.id}
            projectId={project?.id}
            pendingFiles={project ? undefined : pendingFiles}
            onPendingFilesChange={project ? undefined : setPendingFiles}
            pendingAttachmentIds={project ? undefined : pendingAttachmentIds}
            onPendingAttachmentIdsChange={
              project ? undefined : setPendingAttachmentIds
            }
          />
        </div>
      </form>
    </Dialog>
  );
}

