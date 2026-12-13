import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  CircleDot,
  Database,
  FileText,
  LibraryBig,
  Orbit
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

interface PlannedConfig {
  prefix: string;
  icon: typeof BookOpen;
  actionHref?: string;
}

const configs: Record<string, PlannedConfig> = {
  "/literature": { prefix: "literature:planned", icon: BookOpen },
  "/data-library": {
    prefix: "datasets:planned",
    icon: Database,
    actionHref: "/settings/storage"
  },
  "/analysis-lab": {
    prefix: "analysis:planned",
    icon: BarChart3,
    actionHref: "/settings/storage"
  },
  "/python-lab": {
    prefix: "python:planned",
    icon: CircleDot,
    actionHref: "/settings/python"
  },
  "/ai-lab": {
    prefix: "ai:plannedLab",
    icon: Orbit,
    actionHref: "/settings/ai-models"
  },
  "/ai-assistant": {
    prefix: "ai:plannedAssistant",
    icon: Bot,
    actionHref: "/settings/ai-models"
  },
  "/knowledge-base": {
    prefix: "common:plannedExtra.knowledge",
    icon: LibraryBig
  },
  "/writing": {
    prefix: "common:plannedExtra.writing",
    icon: FileText
  }
};

export function PlannedPage() {
  const { t } = useTranslation([
    "common",
    "literature",
    "datasets",
    "analysis",
    "python",
    "ai"
  ]);
  const location = useLocation();
  const config = configs[location.pathname];

  if (!config) return null;
  const Icon = config.icon;
  const tr = (key: string) => t(`${config.prefix}.${key}`);
  return (
    <>
      <PageHeader title={tr("title")} />
      <div className="[container-type:inline-size]">
        <Card className="flex max-w-full flex-col gap-3 p-4 sm:p-6 [@container_(min-width:36rem)]:w-fit [@container_(min-width:36rem)]:min-w-[30rem] [@container_(min-width:36rem)]:flex-row [@container_(min-width:36rem)]:items-center [@container_(min-width:36rem)]:justify-between [@container_(min-width:36rem)]:gap-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary sm:h-12 sm:w-12">
              <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h2 className="min-w-0 break-words text-base font-semibold leading-snug text-ink sm:text-lg">
              {tr("status")}
            </h2>
          </div>
          {config.actionHref && (
            <Button asChild variant="secondary" className="min-h-11 self-start text-sm [@container_(min-width:36rem)]:self-center">
              <Link to={config.actionHref}>
                {tr("action")}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </Card>
      </div>
    </>
  );
}
