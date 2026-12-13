import { UploadCloud } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export function AttachmentDropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const { t } = useTranslation("planner");
  const [dragActive, setDragActive] = useState(false);

  return (
    <label
      className={cn(
        "flex min-h-16 cursor-pointer items-center justify-center gap-3 rounded-lg border border-dashed px-3 py-2 text-center transition focus-within:ring-2 focus-within:ring-focus-ring",
        dragActive
          ? "border-primary bg-primary-soft/45"
          : "border-line bg-surface hover:border-primary/35 hover:bg-surface-hover"
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragActive(false);
        onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <input
        type="file"
        multiple
        className="sr-only"
        aria-label={t("common.chooseFiles")}
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <UploadCloud className="h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block break-words text-sm font-medium leading-5 text-ink">{t("common.dropFiles")}</span>
        <span className="block text-[13px] leading-5 text-secondary">{t("attachments.fileSizeLimit")}</span>
      </span>
    </label>
  );
}
