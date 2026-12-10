import { meta as tactileRatchetStepperMeta } from "@/specimens/tactile-ratchet-stepper/meta";
import { meta as themeEclipseToggleMeta } from "@/specimens/theme-eclipse-toggle/meta";
import { meta as springTabPillMeta } from "@/specimens/spring-tab-pill/meta";
import { meta as likeBurstMeta } from "@/specimens/like-burst/meta";
import { meta as stackedCardDeckMeta } from "@/specimens/stacked-card-deck/meta";
import { meta as variableWeightWaveMeta } from "@/specimens/variable-weight-wave/meta";
import { meta as accordionSplitDeckMeta } from "@/specimens/accordion-split-deck/meta";
import { meta as holdLikeMeta } from "@/specimens/hold-like/meta";
import { meta as disclosureAccordionMeta } from "@/specimens/disclosure-accordion/meta";
import { meta as textScrambleDecodeMeta } from "@/specimens/text-scramble-decode/meta";
import { meta as spotlightTextRevealMeta } from "@/specimens/spotlight-text-reveal/meta";
import { meta as progressPaginationMeta } from "@/specimens/progress-pagination/meta";
import { meta as liquidPullRefreshMeta } from "@/specimens/liquid-pull-refresh/meta";
import { meta as dynamicBentoGridMeta } from "@/specimens/dynamic-bento-grid/meta";
import { meta as collapsibleSidebarMeta } from "@/specimens/collapsible-sidebar/meta";
import { meta as promptBoxMeta } from "@/specimens/prompt-box/meta";
import { meta as streamingReplyMeta } from "@/specimens/streaming-reply/meta";
import { meta as holdToConfirmMeta } from "@/specimens/hold-to-confirm/meta";
import { meta as otpInputMeta } from "@/specimens/otp-input/meta";
import { meta as wordRollMeta } from "@/specimens/word-roll/meta";
import { meta as morphingActionPillMeta } from "@/specimens/morphing-action-pill/meta";
import { meta as depthFocusRailMeta } from "@/specimens/depth-focus-rail/meta";
import { meta as miniBarMorphMeta } from "@/specimens/mini-bar-morph/meta";
import type {
  Specimen,
  SpecimenComponentProps,
  SpecimenDocs,
  SpecimenVisualId,
} from "@/specimens/types";

export type {
  Specimen,
  SpecimenComponentProps,
  SpecimenDocs,
  SpecimenVisualId,
};

/**
 * Lightweight catalog shipped in the initial bench bundle.
 * Heavy Prompt / Code payloads live in per-specimen `docs.ts` chunks loaded on demand.
 */
export const SPECIMENS: Specimen[] = [
  tactileRatchetStepperMeta,
  themeEclipseToggleMeta,
  springTabPillMeta,
  likeBurstMeta,
  stackedCardDeckMeta,
  variableWeightWaveMeta,
  accordionSplitDeckMeta,
  holdLikeMeta,
  disclosureAccordionMeta,
  textScrambleDecodeMeta,
  spotlightTextRevealMeta,
  progressPaginationMeta,
  liquidPullRefreshMeta,
  dynamicBentoGridMeta,
  collapsibleSidebarMeta,
  promptBoxMeta,
  streamingReplyMeta,
  holdToConfirmMeta,
  otpInputMeta,
  wordRollMeta,
  morphingActionPillMeta,
  depthFocusRailMeta,
  miniBarMorphMeta,
];

const DOC_LOADERS: Record<SpecimenVisualId, () => Promise<{ docs: SpecimenDocs }>> = {
  "tactile-ratchet-stepper": () => import("@/specimens/tactile-ratchet-stepper/docs"),
  "theme-eclipse-toggle": () => import("@/specimens/theme-eclipse-toggle/docs"),
  "spring-tab-pill": () => import("@/specimens/spring-tab-pill/docs"),
  "like-burst": () => import("@/specimens/like-burst/docs"),
  "stacked-card-deck": () => import("@/specimens/stacked-card-deck/docs"),
  "variable-weight-wave": () => import("@/specimens/variable-weight-wave/docs"),
  "accordion-split-deck": () => import("@/specimens/accordion-split-deck/docs"),
  "hold-like": () => import("@/specimens/hold-like/docs"),
  "disclosure-accordion": () => import("@/specimens/disclosure-accordion/docs"),
  "text-scramble-decode": () => import("@/specimens/text-scramble-decode/docs"),
  "spotlight-text-reveal": () => import("@/specimens/spotlight-text-reveal/docs"),
  "progress-pagination": () => import("@/specimens/progress-pagination/docs"),
  "liquid-pull-refresh": () => import("@/specimens/liquid-pull-refresh/docs"),
  "dynamic-bento-grid": () => import("@/specimens/dynamic-bento-grid/docs"),
  "collapsible-sidebar": () => import("@/specimens/collapsible-sidebar/docs"),
  "prompt-box": () => import("@/specimens/prompt-box/docs"),
  "streaming-reply": () => import("@/specimens/streaming-reply/docs"),
  "hold-to-confirm": () => import("@/specimens/hold-to-confirm/docs"),
  "otp-input": () => import("@/specimens/otp-input/docs"),
  "word-roll": () => import("@/specimens/word-roll/docs"),
  "morphing-action-pill": () => import("@/specimens/morphing-action-pill/docs"),
  "depth-focus-rail": () => import("@/specimens/depth-focus-rail/docs"),
  "mini-bar-morph": () => import("@/specimens/mini-bar-morph/docs"),
};

const docsCache = new Map<SpecimenVisualId, SpecimenDocs>();

export function getCachedSpecimenDocs(visualId: SpecimenVisualId): SpecimenDocs | null {
  return docsCache.get(visualId) ?? null;
}

/** Lazy-loads and caches a specimen's Prompt + Code chunk on demand. */
export async function loadSpecimenDocs(specimen: Specimen): Promise<SpecimenDocs | null> {
  const cached = docsCache.get(specimen.visualId);
  if (cached) return cached;

  const loader = DOC_LOADERS[specimen.visualId];
  if (!loader) return null;

  const mod = await loader();
  docsCache.set(specimen.visualId, mod.docs);
  return mod.docs;
}
