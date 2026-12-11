import type { FilterCategory, Locale } from "@/lib/i18n";

export type SpecimenVisualId =
  | "tactile-ratchet-stepper"
  | "theme-eclipse-toggle"
  | "spring-tab-pill"
  | "like-burst"
  | "stacked-card-deck"
  | "variable-weight-wave"
  | "accordion-split-deck"
  | "hold-like"
  | "disclosure-accordion"
  | "text-scramble-decode"
  | "spotlight-text-reveal"
  | "progress-pagination"
  | "liquid-pull-refresh"
  | "dynamic-bento-grid"
  | "collapsible-sidebar"
  | "prompt-box"
  | "streaming-reply"
  | "hold-to-confirm"
  | "otp-input"
  | "word-roll"
  | "morphing-action-pill"
  | "depth-focus-rail";

/** Lazy-loaded copyable Prompt and standalone component code */
export interface SpecimenDocs {
  prompt?: string;
  code?: string;
}

/** Lightweight specimen metadata shipped in the bench catalog bundle */
export interface Specimen {
  id: string;
  slug: string;
  visualId: SpecimenVisualId;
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
