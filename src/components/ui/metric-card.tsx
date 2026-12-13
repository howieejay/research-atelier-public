import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type MetricAction = { href: string } | { onClick: () => void; dialog?: boolean };

export function MetricCard({
  label,
  action,
  children,
  className
}: {
  label: string;
  action: MetricAction;
  children: ReactNode;
  className?: string;
}) {
  const trigger = {
    "aria-label": label,
    className: "absolute inset-0 z-20 cursor-pointer rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
  };

  return (
    <Card interactive className={cn("relative min-w-0 pr-8", className)}>
      {children}
      {"href" in action ? (
        <Link to={action.href} {...trigger} />
      ) : (
        <button
          type="button"
          onClick={action.onClick}
          aria-haspopup={action.dialog ? "dialog" : undefined}
          {...trigger}
        />
      )}
      <ArrowRight className="pointer-events-none absolute bottom-3 right-3 h-3.5 w-3.5 text-primary" aria-hidden="true" />
    </Card>
  );
}
