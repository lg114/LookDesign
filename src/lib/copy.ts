import type { ViewCategory } from "@/data/specimens";

export type SidebarSection = ViewCategory | "liked";

export const QUICK_TAGS = ["input", "drag", "button", "list", "toggle", "navigation"] as const;
export type QuickTag = (typeof QUICK_TAGS)[number];

export const COPY = {
  skip: "Skip",
  menu: "Menu",
  close: "Close",
  collapse: "Collapse",
  expand: "Expand",
  search: "Search",
  clear: "Clear",
  categories: "Categories",
  tags: "Tags",
  nav: "Navigation",
  gallery: "Demos",
  dark: "Dark",
  light: "Light",
  toDark: "Dark mode",
  toLight: "Light mode",
  prompt: "Prompt",
  code: "Code",
  copyPrompt: "Copy prompt",
  copyCode: "Copy code",
  copied: "Copied",
  like: "Like",
  unlike: "Unlike",
  reset: "Reset",
  empty: "Empty",
  noLikes: "No likes",
  sections: {
    all: "All",
    motion: "Motion",
    component: "UI",
    layout: "Layout",
    typography: "Type",
    liked: "Liked",
  } as Record<SidebarSection, string>,
  tagLabels: {
    input: "input",
    drag: "drag",
    button: "button",
    list: "list",
    toggle: "toggle",
    navigation: "nav",
  } as Record<QuickTag, string>,
  noMatch: (q: string) => `No match: “${q}”`,
  noTag: (t: string) => `None in #${t}`,
  countStatus: (n: number) => (n === 1 ? "1 demo" : `${n} demos`),
  clearTag: (t: string) => `Clear #${t}`,
  removeFilter: (label: string) => `Remove ${label}`,
  activeFilters: "Active filters",
} as const;

export function getTagLabel(tag: string): string {
  const dict = COPY.tagLabels as Record<string, string>;
  return dict[tag] ?? tag;
}
