import { api } from "@/lib/api";
import type {
  AttachmentCategory,
  AttachmentResourceType,
  AttachmentStage
} from "@/lib/types";

export async function uploadPendingAttachments(
  files: File[],
  options: {
    resourceType: AttachmentResourceType;
    resourceId: string;
    projectId?: string | null;
    category?: AttachmentCategory;
    stage?: AttachmentStage;
  }
) {
  for (const file of files) {
    await api.uploadAttachment(file, {
      category: options.category ?? "research_materials",
      stage: options.stage ?? "in_progress",
      project_id: options.projectId ?? undefined,
      resource_type: options.resourceType,
      resource_id: options.resourceId
    });
  }
}
