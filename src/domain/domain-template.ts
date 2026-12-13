export type DomainTemplateSource = "built-in" | "local" | "community";

export interface DomainTaskTemplate {
  titleKey: string;
  descriptionKey?: string;
  priority?: "low" | "medium" | "high";
  dueInDays?: number;
}

/**
 * A future optional domain preset. Core product defaults must remain neutral.
 * The current release reserves this contract but installs no templates.
 */
export interface DomainTemplate {
  id: string;
  version: string;
  nameKey: string;
  descriptionKey: string;
  source: DomainTemplateSource;
  disciplines?: string[];
  projectDefaults?: {
    titleKey?: string;
    categoryKey?: string;
    descriptionKey?: string;
  };
  taskTemplates?: DomainTaskTemplate[];
  modulePresets?: string[];
}

export const DEFAULT_DOMAIN_TEMPLATES: readonly DomainTemplate[] = [];
