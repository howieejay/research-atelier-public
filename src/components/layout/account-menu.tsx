import { useQuery } from "@tanstack/react-query";
import { ListTodo, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown";
import { AppStatusIndicator } from "@/components/ui/status-indicator";
import { api } from "@/lib/api";

type AccountStatus = {
  displayName: string;
  serviceLabel: string;
  serviceTone: "success" | "warning" | "error";
};

export function AccountMenu({
  trigger,
  side = "bottom",
  align = "end",
  onNavigate
}: {
  trigger: (account: AccountStatus) => ReactElement;
  side?: "top" | "right" | "bottom";
  align?: "start" | "end";
  onNavigate?: () => void;
}) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 10_000, retry: 0 });
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.getSettings });
  const displayName = settings.data?.["general.display_name"] || t("sidebar.role");
  const serviceState = health.isPending
    ? "starting"
    : health.isError || !health.data
      ? "unavailable"
      : health.data.database !== "ok"
        ? "databaseError"
        : health.data.storage !== "ok" ? "storageError" : "online";
  const serviceTone = serviceState === "online" ? "success" : serviceState === "starting" ? "warning" : "error";
  const serviceLabel = t(`topbar.service.${serviceState}`);

  function openCreation(path: string) {
    navigate(path);
    onNavigate?.();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger({ displayName, serviceLabel, serviceTone })}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align}>
        <DropdownMenuLabel className="break-words text-sm normal-case tracking-normal text-ink">{displayName}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => openCreation("/projects?new=1")}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("topbar.newProject")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openCreation("/tasks?new=1")}>
          <ListTodo className="h-4 w-4" aria-hidden="true" />
          {t("topbar.newTask")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 text-[13px] text-secondary">
          <AppStatusIndicator tone={serviceTone} label={serviceLabel} />
          <Button variant="ghost" size="sm" className="ml-auto min-h-8 px-2 text-[13px]" loading={health.isFetching} onClick={() => void health.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("topbar.checkAgain")}
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
