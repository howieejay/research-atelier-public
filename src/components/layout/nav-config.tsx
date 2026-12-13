import {
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  CalendarRange,
  ChartNoAxesCombined,
  Code2,
  Database,
  HardDrive,
  History,
  FileText,
  FolderKanban,
  House,
  LibraryBig,
  ListTodo,
  Laptop,
  NotebookPen,
  Palette,
  Save,
  Settings,
  Settings2,
  ShieldCheck,
  TerminalSquare,
  Brain
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  labelKey: string;
  href: string;
  icon: LucideIcon;
  end?: boolean;
}

export interface NavGroup {
  labelKey: string;
  landingHref: string;
  items: NavItem[];
}

export const researchResourcesLanding = "/research-resources";
export const researchToolsLanding = "/analysis-lab";

export const navGroups: NavGroup[] = [
  {
    labelKey: "nav.groups.workspace",
    landingHref: "/",
    items: [
      { labelKey: "nav.dashboard", href: "/", icon: House, end: true },
      { labelKey: "nav.projects", href: "/projects", icon: FolderKanban },
      { labelKey: "nav.tasks", href: "/tasks", icon: ListTodo },
      { labelKey: "nav.calendar", href: "/calendar", icon: CalendarDays }
    ]
  },
  {
    labelKey: "nav.groups.planner",
    landingHref: "/planner",
    items: [
      {
        labelKey: "nav.plannerOverview",
        href: "/planner",
        icon: ListTodo,
        end: true
      },
      {
        labelKey: "nav.plannerDaily",
        href: "/planner/daily",
        icon: CalendarDays
      },
      {
        labelKey: "nav.plannerWeekly",
        href: "/planner/weekly",
        icon: CalendarRange
      },
      {
        labelKey: "nav.workLog",
        href: "/planner/logs",
        icon: NotebookPen
      },
      {
        labelKey: "nav.reports",
        href: "/planner/reports",
        icon: FileText
      },
      {
        labelKey: "nav.plannerAnalytics",
        href: "/planner/analytics",
        icon: BarChart3
      }
    ]
  },
  {
    labelKey: "nav.groups.researchResources",
    landingHref: researchResourcesLanding,
    items: [
      { labelKey: "nav.resourcesOverview", href: researchResourcesLanding, icon: LibraryBig },
      { labelKey: "nav.literature", href: "/literature", icon: BookOpen },
      { labelKey: "nav.venues", href: "/venues", icon: CalendarRange },
      { labelKey: "nav.attachments", href: "/attachments", icon: FileText },
      { labelKey: "nav.dataLibrary", href: "/data-library", icon: Database },
      { labelKey: "nav.knowledgeBase", href: "/knowledge-base", icon: Brain }
    ]
  },
  {
    labelKey: "nav.groups.researchTools",
    landingHref: researchToolsLanding,
    items: [
      {
        labelKey: "nav.analysisLab",
        href: researchToolsLanding,
        icon: ChartNoAxesCombined
      },
      { labelKey: "nav.pythonLab", href: "/python-lab", icon: Code2 },
      { labelKey: "nav.aiLab", href: "/ai-lab", icon: Bot },
      { labelKey: "nav.writing", href: "/writing", icon: NotebookPen }
    ]
  },
  {
    labelKey: "nav.groups.personal",
    landingHref: "/notes",
    items: [
      { labelKey: "nav.notes", href: "/notes", icon: BookOpen },
      { labelKey: "nav.researchAnalytics", href: "/research-analytics", icon: BarChart3 }
    ]
  }
];

export const sidebarToolItems: NavItem[] = [
  {
    labelKey: "nav.aiAssistant",
    href: "/ai-assistant",
    icon: Bot
  },
  {
    labelKey: "nav.settings",
    href: "/settings/general",
    icon: Settings
  }
];

export const settingsSections: NavItem[] = [
  { href: "/settings/general", labelKey: "layout.general", icon: Settings2 },
  { href: "/settings/appearance", labelKey: "layout.appearance", icon: Palette },
  { href: "/settings/storage", labelKey: "layout.storage", icon: HardDrive },
  { href: "/settings/python", labelKey: "layout.python", icon: TerminalSquare },
  { href: "/settings/ide", labelKey: "layout.ide", icon: Laptop },
  { href: "/settings/ai-models", labelKey: "layout.aiModels", icon: Bot },
  { href: "/settings/security", labelKey: "layout.security", icon: ShieldCheck },
  { href: "/settings/backup", labelKey: "layout.backup", icon: Save },
  { href: "/settings/logs", labelKey: "layout.logs", icon: History }
];

interface BreadcrumbItem {
  labelKey: string;
  href?: string;
}

const workspace = { href: "/", labelKey: "nav.groups.workspace" };
const projectList = { href: "/projects", labelKey: "nav.projects" };
const settings = { href: "/settings/general", labelKey: "nav.settings" };
const groupedItems = navGroups.flatMap((group) => group.items.map((item) => ({ group, item })));
const breadcrumbLabels: Record<string, string> = {
  "/planner/logs": "planner:logs.title",
  "/planner/reports": "planner:reports.title",
  "/attachments": "planner:attachments.title"
};

export function getBreadcrumbs(pathname: string): BreadcrumbItem[] {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (/^\/projects\/[^/]+$/.test(path)) return [workspace, projectList];
  const settingsPage = settingsSections.find((section) => section.href === path);
  if (settingsPage) {
    return [
      { labelKey: settings.labelKey, href: path === settings.href ? undefined : settings.href },
      { labelKey: `settings:${settingsPage.labelKey}` }
    ];
  }
  const match = groupedItems.find(({ item }) => item.href === path);
  if (match) {
    const { group, item } = match;
    return [
      { labelKey: group.labelKey, href: path === group.landingHref ? undefined : group.landingHref },
      { labelKey: breadcrumbLabels[path] ?? item.labelKey }
    ];
  }
  const tool = sidebarToolItems.find((item) => item.href === path);
  return tool ? [{ labelKey: tool.labelKey }] : [workspace];
}
