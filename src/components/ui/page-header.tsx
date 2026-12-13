import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { getBreadcrumbs } from "@/components/layout/nav-config";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  const { t } = useTranslation("common");
  const current = getBreadcrumbs(useLocation().pathname).at(-1);
  const titleInBreadcrumb = Boolean(current && !current.href && t(current.labelKey) === title);

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className={cn("min-w-0", titleInBreadcrumb && !description && !eyebrow && "sr-only")}>
        {eyebrow ? (
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
            {eyebrow}
          </p>
        ) : null}
        <h1 className={titleInBreadcrumb ? "sr-only" : "text-2xl font-semibold tracking-[-0.025em] text-ink"}>
          {title}
        </h1>
        {description && (
          <p className={cn("break-words text-[13px] leading-5 text-secondary", !titleInBreadcrumb && "mt-1.5")}>{description}</p>
        )}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:ml-auto">{actions}</div>
      ) : null}
    </div>
  );
}

