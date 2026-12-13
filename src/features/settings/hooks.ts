import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppToast as toast } from "@/components/ui/toast";
import { useTranslation } from "react-i18next";
import { api } from "@/lib/api";

export function useSettingsQuery() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: api.getSettings
  });
}

export function useUpdateSetting() {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) =>
      api.updateSetting(key, value),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: () => {
      toast.error(t("common.saveFailed"));
    }
  });
}

