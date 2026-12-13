import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { Toaster } from "sonner";
import type { PropsWithChildren } from "react";
import { LanguageSync } from "@/i18n/language-sync";
import { ThemeProvider } from "@/theme/theme-provider";
import { useTheme } from "@/theme/theme-context";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
      refetchOnWindowFocus: false
    },
    mutations: {
      retry: 0
    }
  }
});

export function Providers({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider delayDuration={250}>
          <LanguageSync />
          {children}
          <ThemedToaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  const offset = { bottom: "var(--quick-note-clearance)" };
  return (
    <Toaster
      position="bottom-right"
      offset={offset}
      mobileOffset={offset}
      theme={resolvedTheme}
      toastOptions={{
        className: "font-sans",
        duration: 4200
      }}
      richColors
      closeButton
    />
  );
}

