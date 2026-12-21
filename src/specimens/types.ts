export type FilterCategory = "motion" | "component" | "layout" | "typography";

export type ViewCategory = FilterCategory | "all";

/** Lazy-loaded copyable Prompt and standalone component code */
export interface SpecimenDocs {
  prompt?: string;
  code?: string;
}

/** Lightweight specimen metadata shipped in the bench catalog bundle */
export interface Specimen {
  id: string;
  /** Registry key: also the folder name and the `/s/<slug>`-style identifier. */
  slug: string;
  title: string;
  /** One-line plain description for search, detail views, and catalogs. */
  summary: string;
  /** Lowercase functional and synonym keywords for search and grouping. */
  tags: string[];
  categories: FilterCategory[];
  /** Opts this specimen into the single-focus auto-demo scheduler. */
  autoPlay: boolean;
  /** Spans two columns on wider bento viewports for editorial pacing. */
  featured?: boolean;
  hasDocs?: boolean;
}

export interface SpecimenComponentProps {
  interactive?: boolean;
  playing?: boolean;
}
