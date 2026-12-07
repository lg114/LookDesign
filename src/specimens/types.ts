import type { FilterCategory, Locale } from "@/lib/i18n";

export type SpecimenVisualId =
  | "tactile-ratchet-stepper"
  | "bilingual-text-morph";

export interface DesignTokenSwatch {
  name: string;
  hex: string;
}

export interface SpecimenControl {
  key: string;
  labelZh: string;
  labelEn: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

/** Heavy AI export documentation loaded on demand when inspecting a specimen */
export interface SpecimenDocs {
  prompt?: string;
  code?: string;
  skillMd?: string;
}

/** Lightweight specimen metadata shipped in the bench catalog bundle */
export interface Specimen {
  id: string;
  slug: string;
  visualId: SpecimenVisualId;
  titleZh: string;
  titleEn: string;
  subtitleZh?: string;
  subtitleEn?: string;
  categories: Exclude<FilterCategory, "all">[];
  /** Natural width / height ratio used by row-first JS masonry & CSS aspect-ratio */
  aspectRatio: number;
  hasVideo: boolean;
  /** Real hardware or viewport presentation frame for the specimen */
  deviceFrame?: "iphone" | "browser" | "stage";
  /** Curated per-card bench darkroom backdrop gradient / color */
  stageBackdrop?: string;
  /** Representative poster keyframe in [0, 1], never a blank black frame */
  posterProgress: number;
  /** Loop duration in milliseconds at 1x speed */
  durationMs: number;
  /** Reserved analytics counter — the UI renders zero counters by design; keep at 0 until stats ship. */
  views: number;
  /** Reserved engagement baseline — never rendered; like state lives in local collections, not this field. */
  likes: number;
  /** Optional front-face live motion controls (omit when none exist — never render an empty bar) */
  controls?: SpecimenControl[];
  tokens?: DesignTokenSwatch[];
  typographyMeta?: string;
  layoutMeta?: string;
  cli?: string;
  introZh?: string;
  introEn?: string;
  /** Whether this specimen provides lazy-loaded Prompt / SKILL.md documentation */
  hasDocs?: boolean;
  /** Whether the prompt follows LookDesign's align-first agent interview protocol */
  alignFirst?: boolean;
  /** Optional inline docs (prefer lazy-loading via `loadSpecimenDocs` to keep the homepage bundle small) */
  prompt?: string;
  code?: string;
  skillMd?: string;
  designNotesZh?: string[];
  designNotesEn?: string[];
}

export interface SpecimenComponentProps {
  interactive?: boolean;
  large?: boolean;
  playing?: boolean;
  compact?: boolean;
  locale?: Locale;
  params?: Record<string, number>;
}

/**
 * Checks whether a specimen's prompt follows LookDesign's align-first protocol
 * (inspect host stack -> clarify preferences step-by-step -> adapt to existing theme).
 */
export function hasAlignFirstProtocol(
  specimen: Specimen,
  docs?: SpecimenDocs | null
): boolean {
  if (typeof specimen.alignFirst === "boolean") return specimen.alignFirst;
  const prompt = docs?.prompt ?? specimen.prompt;
  return Boolean(prompt?.includes("0. Start from what exists"));
}
