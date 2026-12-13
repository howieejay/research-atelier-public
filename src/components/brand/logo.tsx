import { cn } from "@/lib/utils";
import { useTheme } from "@/theme/theme-context";

export function LogoMark({ className }: { className?: string }) {
  const { resolvedTheme } = useTheme();
  return (
    <img
      src={resolvedTheme === "dark" ? "/observation-reverse.svg" : "/observation-original.svg"}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("h-8 w-8 shrink-0", className)}
    />
  );
}
