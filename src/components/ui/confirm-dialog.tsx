import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  loading = false,
  onConfirm,
  className,
  children
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      role="alertdialog"
      size="sm"
      className={className}
      footerClassName="flex-wrap"
      footer={
        <>
          <Button variant="ghost" className="text-sm" onClick={() => onOpenChange(false)} disabled={loading}>
            {t("actions.cancel")}
          </Button>
          <Button
            variant={destructive ? "destructive" : "primary"}
            className="text-sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel ?? t("actions.confirm")}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

export const AppAlertDialog = ConfirmDialog;

