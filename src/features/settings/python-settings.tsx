import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleDot,
  Plus,
  Star,
  TerminalSquare,
  Trash2
} from "lucide-react";
import { useState } from "react";
import { AppToast as toast } from "@/components/ui/toast";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { AppAlert, EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { AppSwitch } from "@/components/ui/switch";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { api } from "@/lib/api";
import type { PythonEnvironment } from "@/lib/types";
import { relativeTime } from "@/lib/utils";

type EnvKind = "system" | "conda" | "venv";

export function PythonSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<PythonEnvironment | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<EnvKind>("conda");
  const [path, setPath] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [detectedVersion, setDetectedVersion] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<{ name?: string; path?: string }>({});

  const environmentsQuery = useQuery({
    queryKey: ["python-environments"],
    queryFn: api.listPythonEnvironments
  });

  const detectMutation = useMutation({
    mutationFn: () => api.detectPython(path),
    onSuccess: (result) => {
      setDetectedVersion(result.version);
      toast.success(t("settings:python.detectedToast", { version: result.version }));
    },
    onError: () => {
      setDetectedVersion(null);
      toast.error(t("settings:python.detectionFailed"));
    }
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.createPythonEnvironment({
        name,
        kind,
        path,
        is_default: isDefault
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["python-environments"] });
      toast.success(t("settings:python.registered"));
      setModalOpen(false);
      setName("");
      setPath("");
      setIsDefault(false);
      setDetectedVersion(null);
      setFormErrors({});
    },
    onError: () => {
      toast.error(t("settings:python.registrationFailed"));
    }
  });

  const defaultMutation = useMutation({
    mutationFn: (id: string) => api.updatePythonEnvironment(id, { is_default: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["python-environments"] });
      toast.success(t("settings:python.defaultUpdated"));
    }
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.archivePythonEnvironment(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["python-environments"] });
      toast.success(t("settings:python.removed"));
      setArchiveTarget(null);
    }
  });

  const openNew = () => {
    setName("");
    setKind("conda");
    setPath("");
    setIsDefault(false);
    setDetectedVersion(null);
    setFormErrors({});
    setModalOpen(true);
  };

  const submit = () => {
    const nextErrors = {
      name: name.trim() ? undefined : t("settings:python.nameRequired"),
      path: path.trim() ? undefined : t("settings:python.pathRequired")
    };
    setFormErrors(nextErrors);
    if (nextErrors.name || nextErrors.path) {
      return;
    }
    createMutation.mutate();
  };

  return (
    <SettingsPanel
      title={t("settings:python.title")}
      action={
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={openNew}
        >
          {t("settings:python.add")}
        </Button>
      }
    >
      {environmentsQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadSettings")}
          onRetry={() => environmentsQuery.refetch()}
        />
      ) : environmentsQuery.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : environmentsQuery.data?.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {environmentsQuery.data.map((environment) => (
            <Card key={environment.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <TerminalSquare className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-semibold text-ink">{environment.name}</h3>
                      {environment.is_default ? (
                        <Badge tone="mint">{t("settings:python.default")}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[13px] text-secondary">
                      {environment.kind} · Python{" "}
                      {environment.python_version ?? t("settings:python.unknownVersion")}
                    </p>
                  </div>
                </div>
                <CircleDot className="h-4 w-4 text-mint" aria-hidden="true" />
              </div>
              <p className="mt-3 break-all rounded-lg bg-sidebar px-2.5 py-2 font-mono text-[13px] leading-5 text-secondary">
                {environment.path}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[13px] text-secondary">
                  {t("settings:python.detected", {
                    time: relativeTime(environment.detected_at)
                  })}
                </span>
                <div className="flex items-center gap-1">
                  {!environment.is_default ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Star className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => defaultMutation.mutate(environment.id)}
                    >
                      {t("settings:python.setDefault")}
                    </Button>
                  ) : null}
                  <Button
                    variant="icon"
                    className="h-8 w-8 text-muted hover:text-danger"
                    onClick={() => setArchiveTarget(environment)}
                    aria-label={t("settings:python.removeLabel", {
                      name: environment.name
                    })}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-6">
          <EmptyState
            icon={<TerminalSquare className="h-5 w-5" aria-hidden="true" />}
            title={t("settings:python.emptyTitle")}
            compact
          />
        </Card>
      )}

      <AppAlert tone="info" title={t("settings:python.safetyTitle")}>
        {t("settings:python.safetyDescription")}
      </AppAlert>

      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={t("settings:python.formTitle")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={submit}
            >
              {t("settings:python.register")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field
            label={t("settings:python.displayName")}
            htmlFor="python-name"
            required
            error={formErrors.name}
          >
            <Input
              id="python-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (formErrors.name) setFormErrors((current) => ({ ...current, name: undefined }));
              }}
              placeholder={t("settings:python.displayNamePlaceholder")}
              invalid={Boolean(formErrors.name)}
            />
          </Field>
          <Field label={t("settings:python.environmentType")} htmlFor="python-kind" required>
            <AppSelect
              id="python-kind"
              value={kind}
              onValueChange={(value) => setKind(value as EnvKind)}
              options={[
                { value: "conda", label: "Conda" },
                { value: "venv", label: "venv" },
                { value: "system", label: t("settings:python.systemPython") }
              ]}
            />
          </Field>
          <Field
            label={t("settings:python.interpreterPath")}
            htmlFor="python-path"
            required
            hint={t("settings:python.interpreterHint")}
            error={formErrors.path}
          >
            <div className="flex gap-2">
              <Input
                id="python-path"
                value={path}
                onChange={(event) => {
                  setPath(event.target.value);
                  setDetectedVersion(null);
                  if (formErrors.path) setFormErrors((current) => ({ ...current, path: undefined }));
                }}
                placeholder={t("settings:python.pathPlaceholder")}
                invalid={Boolean(formErrors.path)}
              />
              <Button
                variant="secondary"
                loading={detectMutation.isPending}
                onClick={() => detectMutation.mutate()}
              >
                {t("settings:python.test")}
              </Button>
            </div>
          </Field>
          {detectedVersion ? (
            <div className="flex items-center gap-2 rounded-xl border border-mint/25 bg-mint/10 px-3 py-2.5 text-sm text-mint-strong dark:text-mint">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {t("settings:python.detectedSuccess", { version: detectedVersion })}
            </div>
          ) : null}
          <div className="rounded-xl border border-line bg-sidebar/50 p-3">
            <AppSwitch
              checked={isDefault}
              onCheckedChange={setIsDefault}
              label={t("settings:python.setDefaultCheckbox")}
            />
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={t("settings:python.archiveTitle")}
        description={t("settings:python.archiveDescription", {
          name: archiveTarget?.name ?? t("settings:python.title")
        })}
        confirmLabel={t("settings:python.archiveConfirm")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() =>
          archiveTarget && archiveMutation.mutate(archiveTarget.id)
        }
      />
    </SettingsPanel>
  );
}

