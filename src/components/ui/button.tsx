import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode
} from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-control shrink-0 items-center justify-center gap-2 rounded-control px-3.5 text-[13px] font-medium transition-[background-color,color,border-color,box-shadow,opacity] duration-[var(--motion-fast)] ease-[var(--ease-standard)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary:
          "border border-primary bg-primary text-on-primary shadow-[0_1px_2px_rgb(var(--shadow-color)/0.08)] hover:border-primary-hover hover:bg-primary-hover",
        secondary:
          "border border-line bg-surface text-ink shadow-[0_1px_2px_rgb(var(--shadow-color)/0.04)] hover:border-primary/25 hover:bg-surface-hover",
        outline:
          "border border-line bg-transparent text-ink hover:border-primary/25 hover:bg-surface-hover",
        ghost:
          "border border-transparent bg-transparent text-secondary hover:bg-surface-hover hover:text-ink",
        destructive:
          "border border-danger/20 bg-danger-soft text-danger hover:border-danger/30 hover:bg-danger/15",
        icon:
          "w-control border border-transparent bg-transparent p-0 text-secondary hover:bg-surface-hover hover:text-ink"
      },
      size: {
        sm: "h-control-sm px-2.5 text-xs",
        default: "h-control",
        lg: "h-control-lg px-4 text-[13px]"
      }
    },
    defaultVariants: {
      variant: "secondary",
      size: "default"
    }
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      disabled,
      icon,
      children,
      ...props
    },
    ref
  ) => {
    const Component = asChild ? Slot : "button";
    return (
      <Component
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
        {...props}
      >
        {asChild ? children : (
          <>
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
            {children}
          </>
        )}
      </Component>
    );
  }
);
Button.displayName = "Button";

export const AppButton = Button;
export const AppIconButton = Button;

