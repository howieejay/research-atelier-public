import {
  Archive,
  File,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  type LucideIcon
} from "lucide-react";
import type {
  AttachmentCategory,
  AttachmentStage,
  WorkType
} from "@/lib/types";

export const attachmentCategories: AttachmentCategory[] = [
  "research_materials",
  "raw_data",
  "processed_data",
  "code_scripts",
  "experiment_records",
  "literature",
  "figures_images",
  "intermediate_results",
  "final_reports",
  "final_deliverables",
  "other"
];

export const attachmentStages: AttachmentStage[] = [
  "initial",
  "in_progress",
  "final"
];

export const workTypes: WorkType[] = [
  "research",
  "experiment",
  "data_processing",
  "programming",
  "paper_reading",
  "writing",
  "meeting",
  "learning",
  "other"
];

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${unit}`;
}

export function fileTypeIcon(extension: string): LucideIcon {
  const value = extension.toLowerCase();
  if (["png", "jpg", "jpeg", "svg", "tiff", "bmp", "webp"].includes(value)) {
    return FileImage;
  }
  if (["csv", "xls", "xlsx", "mat", "h5", "hdf5", "npy", "npz", "nc"].includes(value)) {
    return FileSpreadsheet;
  }
  if (["py", "ipynb", "m", "c", "cpp", "java", "js", "ts", "r", "sh"].includes(value)) {
    return FileCode2;
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(value)) {
    return Archive;
  }
  if (["pdf", "doc", "docx", "txt", "md", "ppt", "pptx"].includes(value)) {
    return FileText;
  }
  return File;
}
