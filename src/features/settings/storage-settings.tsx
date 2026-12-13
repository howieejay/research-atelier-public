import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  FolderCheck,
  FolderSearch,
  HardDrive,
  Plus,
  RefreshCw,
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
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";
import { AppSwitch } from "@/components/ui/switch";
import { SettingsPanel } from "@/features/settings/settings-layout";
import { api } from "@/lib/api";
import type { StorageLocation } from "@/lib/types";
import { relativeTime } from "@/lib/utils";

type StorageKind = StorageLocation["kind"];

interface NewStorageForm {
  name: string;
  kind: StorageKind;
  path: string;
  is_default: boolean;
}

const initialForm: NewStorageForm = {
  name: "",
  kind: "projects",
  path: "",
  is_default: false
};

export function StorageSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const kindLabels: Record<StorageKind, string> = {
    projects: t("settings:storage.kinds.projects"),
    literature: t("settings:storage.kinds.literature"),
    datasets: t("settings:storage.kinds.datasets"),
    experiments: t("settings:storage.kinds.experiments"),
    notes: t("settings:storage.kinds.notes"),
    backups: t("settings:storage.kinds.backups"),
    attachments: t("settings:storage.kinds.attachments")
  };
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<NewStorageForm>(initialForm);
  const [formErrors, setFormErrors] = useState<{ name?: string; path?: string }>({});
  const [browsing, setBrowsing] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<StorageLocation | null>(null);

  const storageQuery = useQuery({
    queryKey: ["storage-locations"],
    queryFn: api.listStorage
  });
  const pathInfoQuery = useQuery({
    queryKey: ["path-info"],
    queryFn: api.getPathInfo
  });

  const createMutation = useMutation({
    mutationFn: (payload: NewStorageForm) => api.createStorage({ ...payload }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["storage-locations"] });
      toast.success(t("settings:storage.registered"));
      setModalOpen(false);
      setForm(initialForm);
      setFormErrors({});
    },
    onError: () => {
      toast.error(t("settings:storage.registerFailed"));
    }
  });

  const validateMutation = useMutation({
    mutationFn: (id: string) => api.validateStorage(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["storage-locations"] });
      toast.success(t("settings:storage.pathAvailable"));
    },
    onError: () => {
      toast.error(t("settings:storage.pathCheckFailed"));
    }
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.archiveStorage(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["storage-locations"] });
      toast.success(t("settings:storage.removed"));
      setArchiveTarget(null);
    },
    onError: () => {
      toast.error(t("settings:storage.removeFailed"));
    }
  });

  const browse = async () => {
    setBrowsing(true);
    try {
      const selected = await api.pickDirectory();
      setForm((current) => ({ ...current, path: selected.path }));
      toast.success(
        selected.writable
          ? t("settings:storage.selected")
          : t("settings:storage.selectedReadOnly")
      );
    } catch {
      toast.error(t("settings:general.folderFailed"));
    } finally {
      setBrowsing(false);
    }
  };

  const submit = () => {
    const nextErrors = {
      name: form.name.trim() ? undefined : t("settings:storage.nameRequired"),
      path: form.path.trim() ? undefined : t("settings:storage.pathRequired")
    };
    setFormErrors(nextErrors);
    if (nextErrors.name || nextErrors.path) {
      return;
    }
    createMutation.mutate(form);
  };

  return (
    <SettingsPanel
      title={t("settings:storage.title")}
      action={
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setModalOpen(true)}
        >
          {t("settings:storage.add")}
        </Button>
      }
    >
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Database className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-ink">
              {t("settings:storage.managedDatabase")}
            </h2>
            <p className="mt-1 break-all font-mono text-[13px] leading-5 text-secondary">
              {pathInfoQuery.data?.database_path ?? t("common:states.loading")}
            </p>
            <p className="mt-2 text-sm leading-6 text-secondary">
              {t("settings:storage.databaseDescription")}
            </p>
          </div>
          <Badge tone="blue">{t("settings:common.readOnly")}</Badge>
        </div>
      </Card>

      {storageQuery.isError ? (
        <ErrorState
          description={t("common:errors.loadSettings")}
          onRetry={() => storageQuery.refetch()}
        />
      ) : storageQuery.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : storageQuery.data?.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {storageQuery.data.map((location) => (
            <Card key={location.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-subtle text-secondary">
                    <HardDrive className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-semibold text-ink">{location.name}</h3>
                      {location.is_default ? (
                        <Badge tone="mint">{t("settings:storage.default")}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[13px] text-secondary">
                      {kindLabels[location.kind]}
                    </p>
                  </div>
                </div>
                <Badge tone={location.is_accessible ? "mint" : "red"}>
                      {location.is_accessible
                        ? t("settings:storage.available")
                        : t("settings:storage.missing")}
                </Badge>
              </div>
              <p className="mt-3 break-all rounded-lg bg-sidebar px-2.5 py-2 font-mono text-[13px] leading-5 text-secondary">
                {location.path}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[13px] text-secondary">
                  {t("settings:storage.checked", {
                    time: relativeTime(location.last_checked_at)
                  })}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                    loading={
                      validateMutation.isPending &&
                      validateMutation.variables === location.id
                    }
                    onClick={() => validateMutation.mutate(location.id)}
                  >
                    {t("settings:storage.test")}
                  </Button>
                  <Button
                    variant="icon"
                    className="h-8 w-8 text-muted hover:text-danger"
                    onClick={() => setArchiveTarget(location)}
                    aria-label={t("settings:storage.removeLabel", {
                      name: location.name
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
        <Card className="p-5">
          <EmptyState
            icon={<FolderCheck className="h-5 w-5" aria-hidden="true" />}
            title={t("settings:storage.emptyTitle")}
            description={t("settings:storage.emptyDescription")}
          />
        </Card>
      )}

      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={t("settings:storage.formTitle")}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setModalOpen(false)}
              disabled={createMutation.isPending}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={submit}
            >
              {t("settings:storage.confirmAdd")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field
            label={t("settings:storage.displayName")}
            htmlFor="storage-name"
            required
            error={formErrors.name}
          >
            <Input
              id="storage-name"
              value={form.name}
              onChange={(event) => {
                setForm((current) => ({ ...current, name: event.target.value }));
                if (formErrors.name) setFormErrors((current) => ({ ...current, name: undefined }));
              }}
              placeholder={t("settings:storage.displayNamePlaceholder")}
              invalid={Boolean(formErrors.name)}
            />
          </Field>
          <Field label={t("settings:storage.storageType")} htmlFor="storage-kind" required>
            <AppSelect
              id="storage-kind"
              value={form.kind}
              onValueChange={(value) =>
                setForm((current) => ({ ...current, kind: value as StorageKind }))
              }
              options={Object.entries(kindLabels).map(([value, label]) => ({
                value,
                label
              }))}
            />
          </Field>
          <Field
            label={t("settings:storage.folderPath")}
            htmlFor="storage-path"
            required
            hint={t("settings:storage.folderHint")}
            error={formErrors.path}
          >
            <div className="flex gap-2">
              <Input
                id="storage-path"
                value={form.path}
                onChange={(event) => {
                  setForm((current) => ({ ...current, path: event.target.value }));
                  if (formErrors.path) setFormErrors((current) => ({ ...current, path: undefined }));
                }}
                placeholder={t("settings:storage.folderPlaceholder")}
                invalid={Boolean(formErrors.path)}
              />
              <Button
                variant="secondary"
                loading={browsing}
                onClick={browse}
                icon={<FolderSearch className="h-4 w-4" aria-hidden="true" />}
              >
                {t("common:actions.browse")}
              </Button>
            </div>
          </Field>
          <div className="rounded-xl border border-line bg-sidebar/50 p-3">
            <AppSwitch
              checked={form.is_default}
              onCheckedChange={(checked) =>
                setForm((current) => ({ ...current, is_default: checked }))
              }
              label={t("settings:storage.makeDefault")}
              description={t("settings:storage.makeDefaultHint")}
            />
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={t("settings:storage.archiveTitle")}
        description={t("settings:storage.archiveDescription", {
          name: archiveTarget?.name ?? t("settings:storage.title")
        })}
        confirmLabel={t("settings:storage.archiveConfirm")}
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() =>
          archiveTarget && archiveMutation.mutate(archiveTarget.id)
        }
      />
    </SettingsPanel>
  );
}

