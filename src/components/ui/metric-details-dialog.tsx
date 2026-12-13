import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AppAlert, AppLoading } from "@/components/ui/feedback";

export interface MetricDetailRow {
  id: string;
  title: string;
  href?: string;
  onSelect?: () => void;
  detail?: string | null;
}

export interface MetricDetails {
  title: string;
  rows?: MetricDetailRow[];
  empty?: string;
}

export function MetricDetailsDialog({
  details,
  onClose,
  failed = false,
  onRetry
}: {
  details: MetricDetails;
  onClose: () => void;
  failed?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const trigger = useRef(document.activeElement);
  const { title, rows, empty } = details;

  return (
    <Dialog
      open
      title={title}
      headerClassName="items-center border-b-0 px-4 pt-2 pb-1 [&_h2]:text-base"
      bodyClassName="px-4 pt-0 pb-3"
      onOpenChange={(open) => !open && onClose()}
      onCloseAutoFocus={(event) => {
        if (trigger.current instanceof HTMLElement && trigger.current.isConnected) {
          event.preventDefault();
          trigger.current.focus({ preventScroll: true });
        }
      }}
    >
      {failed ? (
        <AppAlert
          tone="error"
          className="items-center px-3 py-2"
          action={onRetry ? (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              {t("actions.retry")}
            </Button>
          ) : undefined}
        >
          {t("errors.requestFailed")}
        </AppAlert>
      ) : !rows ? (
        <AppLoading className="py-3 text-sm" label={t("states.loading")} />
      ) : rows.length ? (
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row.id} className="py-2 first:pt-0 last:pb-0">
              <p className="break-words text-base font-medium leading-6 text-ink">{row.href ? <a href={row.href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">{row.title} ↗</a> : row.onSelect ? <button type="button" className="text-left text-primary underline underline-offset-4" onClick={row.onSelect}>{row.title}</button> : row.title}</p>
              {row.detail && <p className="break-words text-sm leading-5 text-secondary">{row.detail}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm leading-5 text-secondary">{empty ?? t("states.empty")}</p>
      )}
    </Dialog>
  );
}
