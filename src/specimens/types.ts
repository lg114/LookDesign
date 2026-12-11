import type { FilterCategory, Locale } from "@/lib/i18n";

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
  titleZh: string;
  titleEn: string;
  categories: FilterCategory[];
  /** Opts this specimen into the single-focus auto-demo scheduler. */
  autoPlay: boolean;
  hasDocs?: boolean;
}

export interface SpecimenComponentProps {
  interactive?: boolean;
  playing?: boolean;
  locale?: Locale;
}
