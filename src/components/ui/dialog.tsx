import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Children, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenAutoFocus?: DialogPrimitive.DialogContentProps["onOpenAutoFocus"];
  onCloseAutoFocus?: DialogPrimitive.DialogContentProps["onCloseAutoFocus"];
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  size?: "sm" | "md" | "lg";
  hideHeader?: boolean;
  role?: "dialog" | "alertdialog";
}

export function Dialog({
  open,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
  title,
  description,
  children,
  footer,
  className,
  headerClassName,
  bodyClassName,
  footerClassName,
  size = "md",
  hideHeader = false,
  role = "dialog"
}: DialogProps) {
  const { t } = useTranslation();
  const hasBody = Children.toArray(children).length > 0;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim/45 backdrop-blur-[1px] data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          role={role}
          {...(!description && { "aria-describedby": undefined })}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-dialog border border-line bg-surface shadow-float outline-none data-[state=open]:animate-fade-in",
            size === "sm" && "sm:w-[min(92vw,440px)]",
            size === "md" && "sm:w-[min(92vw,560px)]",
            size === "lg" && "sm:w-[min(92vw,720px)]",
            className
          )}
        >
          {hideHeader ? (
            <div className="sr-only">
              <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description>{description}</DialogPrimitive.Description>
              ) : null}
            </div>
          ) : (
            <div className={cn(
              "flex items-start justify-between gap-4 px-5 py-4",
              hasBody ? "border-b border-line" : footer && "pb-1.5",
              headerClassName
            )}>
              <div className="min-w-0">
                <DialogPrimitive.Title className={cn("font-semibold text-ink", role === "alertdialog" ? "text-lg leading-6" : "text-[15px]")}>
                  {title}
                </DialogPrimitive.Title>
                {description ? (
                  <DialogPrimitive.Description className={cn("mt-1 break-words text-secondary", role === "alertdialog" ? "text-sm leading-6" : "text-[13px] leading-5")}>
                    {description}
                  </DialogPrimitive.Description>
                ) : null}
              </div>
              <DialogPrimitive.Close
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                aria-label={t("modal.close")}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          )}
          {hasBody && (
            <div
              className={cn(
                "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4",
                bodyClassName
              )}
            >
              {children}
            </div>
          )}
          {footer ? (
            <div
              className={cn(
                "flex shrink-0 items-center justify-end gap-2 bg-surface px-5 pb-3",
                hasBody ? "border-t border-line pt-3" : "pt-1.5",
                footerClassName
              )}
            >
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const AppDialog = Dialog;

