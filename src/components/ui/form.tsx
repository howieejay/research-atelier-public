import {
  cloneElement,
  useId,
  isValidElement,
  type ReactElement,
  type ReactNode
} from "react";
import { cn } from "@/lib/utils";

interface AccessibleControlProps {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function Field({
  label,
  htmlFor,
  hint,
  description,
  error,
  required,
  children,
  className
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  description?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const generatedId = useId();
  const fieldId = htmlFor ?? generatedId;
  const helperText = error ?? hint ?? description;
  const descriptionId = helperText ? `${fieldId}-description` : undefined;
  const control = isValidElement<AccessibleControlProps>(children)
    ? cloneElement(children as ReactElement<AccessibleControlProps>, {
        "aria-describedby": descriptionId,
        "aria-invalid": Boolean(error)
      })
    : children;

  return (
    <div className={cn("space-y-1.5", className)} data-invalid={error ? "true" : undefined}>
      <label htmlFor={fieldId} className="block text-[13px] font-medium text-ink">
        {label}
        {required ? <span className="ml-1 text-danger">*</span> : null}
      </label>
      {control}
      {error ? (
        <p
          id={descriptionId}
          className="text-[13px] leading-5 text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : helperText ? (
        <p id={descriptionId} className="text-[13px] leading-5 text-secondary">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

export const AppFormField = Field;

export function AppFormLabel({
  children,
  required = false
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <span className="block text-[13px] font-medium text-ink">
      {children}
      {required ? <span className="ml-1 text-danger">*</span> : null}
    </span>
  );
}

export function AppFormDescription({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-5 text-secondary">{children}</p>;
}

export function AppFormError({ children }: { children: ReactNode }) {
  return (
    <p className="text-[13px] leading-5 text-danger" role="alert">
      {children}
    </p>
  );
}

