import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarRange, Paperclip } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { formatFileSize } from "@/features/attachments/attachment-utils";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export function ResourceOverviewPage() {
  const { t, i18n } = useTranslation(["common", "venues", "planner"]);
  const venues = useQuery({ queryKey: ["venues", "overview"], queryFn: api.venuesOverview });
  const attachments = useQuery({ queryKey: ["attachments", "statistics"], queryFn: api.attachmentStatistics });
  const formatNumber = new Intl.NumberFormat(i18n.resolvedLanguage);

  const cards = [
    {
      title: t("nav.venues"),
      icon: CalendarRange,
      href: "/venues",
      action: t("resourcesOverview.openCatalog"),
      query: venues,
      metrics: venues.data && [
        { label: t("venues:tabs.conferences"), value: formatNumber.format(venues.data.conference_count) },
        { label: t("venues:tabs.journals"), value: formatNumber.format(venues.data.journal_count) },
        { label: t("venues:stats.upcoming30"), value: formatNumber.format(venues.data.upcoming_30_days) }
      ]
    },
    {
      title: t("planner:attachments.title"),
      icon: Paperclip,
      href: "/attachments",
      action: t("resourcesOverview.openAttachments"),
      query: attachments,
      metrics: attachments.data && [
        { label: t("resourcesOverview.fileCount"), value: formatNumber.format(attachments.data.total_count) },
        { label: t("planner:attachments.totalSize"), value: formatFileSize(attachments.data.total_size_bytes) }
      ]
    }
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.resourcesOverview")} description={t("resourcesOverview.description")} />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map(({ title, icon: Icon, href, action, query, metrics }) => (
          <Card key={href} className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-ink">
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              {title}
            </h2>
            {query.isError && !metrics ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm text-secondary" role="alert">{t("resourcesOverview.loadFailed")}</p>
                <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
                  {t("actions.retry")}
                </Button>
              </div>
            ) : metrics ? (
              <dl className={cn("grid grid-cols-2 gap-x-3 gap-y-4", metrics.length === 3 && "sm:grid-cols-3")}>
                {metrics.map(({ label, value }) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[13px] leading-5 text-secondary">{label}</dt>
                    <dd className="mt-1 break-words text-2xl font-semibold tabular-nums text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : <Skeleton className="h-14 w-full" />}
            <div className="mt-auto">
              <Button asChild variant="outline">
                <Link to={href}>
                  {action}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
