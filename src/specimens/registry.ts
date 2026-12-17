import type { ComponentType } from "react";
import type { Specimen, SpecimenComponentProps, SpecimenDocs } from "@/specimens/types";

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
import { meta as viewModeMorphMeta } from "@/specimens/view-mode-morph/meta";
import { meta as inkHighlightSweepMeta } from "@/specimens/ink-highlight-sweep/meta";
import { meta as directionalLetterRollMeta } from "@/specimens/directional-letter-roll/meta";
import { meta as sharedBoundsGridZoomMeta } from "@/specimens/shared-bounds-grid-zoom/meta";
import { meta as elasticPillSwitchMeta } from "@/specimens/elastic-pill-switch/meta";
import { meta as tearOffTicketMeta } from "@/specimens/tear-off-ticket/meta";
import { meta as cookieConsentPillMeta } from "@/specimens/cookie-consent-pill/meta";
import { meta as dragScrubDateRangeMeta } from "@/specimens/drag-scrub-date-range/meta";
import { meta as voiceTapeDictationMeta } from "@/specimens/voice-tape-dictation/meta";
import { meta as swipeToArchiveRowMeta } from "@/specimens/swipe-to-archive-row/meta";
import { meta as springReorderListMeta } from "@/specimens/spring-reorder-list/meta";
import { meta as stackedToastDeckMeta } from "@/specimens/stacked-toast-deck/meta";
import { meta as magneticDropzoneMeta } from "@/specimens/magnetic-dropzone/meta";
import { meta as snapDetentBottomSheetMeta } from "@/specimens/snap-detent-bottom-sheet/meta";
import { meta as magneticSplitPaneMeta } from "@/specimens/magnetic-split-pane/meta";
import { meta as numberFlowOdometerMeta } from "@/specimens/number-flow-odometer/meta";
import { meta as fluidTextUnfoldMeta } from "@/specimens/fluid-text-unfold/meta";
import { meta as adaptiveMediaGridMeta } from "@/specimens/adaptive-media-grid/meta";
import { meta as redactedInkRevealMeta } from "@/specimens/redacted-ink-reveal/meta";
import { meta as ambientWeatherCardMeta } from "@/specimens/ambient-weather-card/meta";
import { meta as passwordRollInputMeta } from "@/specimens/password-roll-input/meta";

interface SpecimenEntry {
  meta: Specimen;
  /** Live component; `next/dynamic` turns each import into its own chunk. */
  component: () => Promise<ComponentType<SpecimenComponentProps>>;
  /** Copyable Prompt + standalone code, fetched the first time it is copied. */
  docs: () => Promise<{ docs: SpecimenDocs }>;
}

/**
 * Single source of truth for the specimen catalog.
 *
 * To add a specimen: create `src/specimens/<slug>/` with `meta.ts`, `docs.ts`
 * and `<Name>.tsx`, then add one entry below. No other file needs editing —
 * the catalog, the component map, the docs loaders and the id union are all
 * derived from this object.
 */
export const SPECIMEN_REGISTRY = {
  "tactile-ratchet-stepper": {
    meta: tactileRatchetStepperMeta,
    component: () =>
      import("@/specimens/tactile-ratchet-stepper/TactileRatchetStepper").then(
        (m) => m.TactileRatchetStepper
      ),
    docs: () => import("@/specimens/tactile-ratchet-stepper/docs"),
  },
  "theme-eclipse-toggle": {
    meta: themeEclipseToggleMeta,
    component: () =>
      import("@/specimens/theme-eclipse-toggle/ThemeEclipseToggle").then(
        (m) => m.ThemeEclipseToggle
      ),
    docs: () => import("@/specimens/theme-eclipse-toggle/docs"),
  },
  "spring-tab-pill": {
    meta: springTabPillMeta,
    component: () => import("@/specimens/spring-tab-pill/SpringTabPill").then((m) => m.SpringTabPill),
    docs: () => import("@/specimens/spring-tab-pill/docs"),
  },
  "like-burst": {
    meta: likeBurstMeta,
    component: () => import("@/specimens/like-burst/LikeBurst").then((m) => m.LikeBurst),
    docs: () => import("@/specimens/like-burst/docs"),
  },
  "stacked-card-deck": {
    meta: stackedCardDeckMeta,
    component: () =>
      import("@/specimens/stacked-card-deck/StackedCardDeck").then((m) => m.StackedCardDeck),
    docs: () => import("@/specimens/stacked-card-deck/docs"),
  },
  "variable-weight-wave": {
    meta: variableWeightWaveMeta,
    component: () =>
      import("@/specimens/variable-weight-wave/VariableWeightWave").then(
        (m) => m.VariableWeightWave
      ),
    docs: () => import("@/specimens/variable-weight-wave/docs"),
  },
  "accordion-split-deck": {
    meta: accordionSplitDeckMeta,
    component: () =>
      import("@/specimens/accordion-split-deck/AccordionSplitDeck").then(
        (m) => m.AccordionSplitDeck
      ),
    docs: () => import("@/specimens/accordion-split-deck/docs"),
  },
  "hold-like": {
    meta: holdLikeMeta,
    component: () => import("@/specimens/hold-like/HoldLike").then((m) => m.HoldLike),
    docs: () => import("@/specimens/hold-like/docs"),
  },
  "disclosure-accordion": {
    meta: disclosureAccordionMeta,
    component: () =>
      import("@/specimens/disclosure-accordion/DisclosureAccordion").then(
        (m) => m.DisclosureAccordion
      ),
    docs: () => import("@/specimens/disclosure-accordion/docs"),
  },
  "text-scramble-decode": {
    meta: textScrambleDecodeMeta,
    component: () =>
      import("@/specimens/text-scramble-decode/TextScrambleDecode").then(
        (m) => m.TextScrambleDecode
      ),
    docs: () => import("@/specimens/text-scramble-decode/docs"),
  },
  "spotlight-text-reveal": {
    meta: spotlightTextRevealMeta,
    component: () =>
      import("@/specimens/spotlight-text-reveal/SpotlightTextReveal").then(
        (m) => m.SpotlightTextReveal
      ),
    docs: () => import("@/specimens/spotlight-text-reveal/docs"),
  },
  "progress-pagination": {
    meta: progressPaginationMeta,
    component: () =>
      import("@/specimens/progress-pagination/ProgressPagination").then(
        (m) => m.ProgressPagination
      ),
    docs: () => import("@/specimens/progress-pagination/docs"),
  },
  "liquid-pull-refresh": {
    meta: liquidPullRefreshMeta,
    component: () =>
      import("@/specimens/liquid-pull-refresh/LiquidPullRefresh").then((m) => m.LiquidPullRefresh),
    docs: () => import("@/specimens/liquid-pull-refresh/docs"),
  },
  "dynamic-bento-grid": {
    meta: dynamicBentoGridMeta,
    component: () =>
      import("@/specimens/dynamic-bento-grid/DynamicBentoGrid").then((m) => m.DynamicBentoGrid),
    docs: () => import("@/specimens/dynamic-bento-grid/docs"),
  },
  "collapsible-sidebar": {
    meta: collapsibleSidebarMeta,
    component: () =>
      import("@/specimens/collapsible-sidebar/CollapsibleSidebar").then(
        (m) => m.CollapsibleSidebar
      ),
    docs: () => import("@/specimens/collapsible-sidebar/docs"),
  },
  "prompt-box": {
    meta: promptBoxMeta,
    component: () => import("@/specimens/prompt-box/PromptBox").then((m) => m.PromptBox),
    docs: () => import("@/specimens/prompt-box/docs"),
  },
  "streaming-reply": {
    meta: streamingReplyMeta,
    component: () => import("@/specimens/streaming-reply/StreamingReply").then((m) => m.StreamingReply),
    docs: () => import("@/specimens/streaming-reply/docs"),
  },
  "hold-to-confirm": {
    meta: holdToConfirmMeta,
    component: () => import("@/specimens/hold-to-confirm/HoldToConfirm").then((m) => m.HoldToConfirm),
    docs: () => import("@/specimens/hold-to-confirm/docs"),
  },
  "otp-input": {
    meta: otpInputMeta,
    component: () => import("@/specimens/otp-input/OTPInput").then((m) => m.OTPInput),
    docs: () => import("@/specimens/otp-input/docs"),
  },
  "word-roll": {
    meta: wordRollMeta,
    component: () => import("@/specimens/word-roll/WordRoll").then((m) => m.WordRoll),
    docs: () => import("@/specimens/word-roll/docs"),
  },
  "morphing-action-pill": {
    meta: morphingActionPillMeta,
    component: () =>
      import("@/specimens/morphing-action-pill/MorphingActionPill").then(
        (m) => m.MorphingActionPill
      ),
    docs: () => import("@/specimens/morphing-action-pill/docs"),
  },
  "depth-focus-rail": {
    meta: depthFocusRailMeta,
    component: () => import("@/specimens/depth-focus-rail/DepthFocusRail").then((m) => m.DepthFocusRail),
    docs: () => import("@/specimens/depth-focus-rail/docs"),
  },
  "view-mode-morph": {
    meta: viewModeMorphMeta,
    component: () => import("@/specimens/view-mode-morph/ViewModeMorph").then((m) => m.ViewModeMorph),
    docs: () => import("@/specimens/view-mode-morph/docs"),
  },
  "ink-highlight-sweep": {
    meta: inkHighlightSweepMeta,
    component: () =>
      import("@/specimens/ink-highlight-sweep/InkHighlightSweep").then((m) => m.InkHighlightSweep),
    docs: () => import("@/specimens/ink-highlight-sweep/docs"),
  },
  "directional-letter-roll": {
    meta: directionalLetterRollMeta,
    component: () =>
      import("@/specimens/directional-letter-roll/DirectionalLetterRoll").then(
        (m) => m.DirectionalLetterRoll
      ),
    docs: () => import("@/specimens/directional-letter-roll/docs"),
  },
  "shared-bounds-grid-zoom": {
    meta: sharedBoundsGridZoomMeta,
    component: () =>
      import("@/specimens/shared-bounds-grid-zoom/SharedBoundsGridZoom").then(
        (m) => m.SharedBoundsGridZoom
      ),
    docs: () => import("@/specimens/shared-bounds-grid-zoom/docs"),
  },
  "elastic-pill-switch": {
    meta: elasticPillSwitchMeta,
    component: () =>
      import("@/specimens/elastic-pill-switch/ElasticPillSwitch").then((m) => m.ElasticPillSwitch),
    docs: () => import("@/specimens/elastic-pill-switch/docs"),
  },
  "tear-off-ticket": {
    meta: tearOffTicketMeta,
    component: () =>
      import("@/specimens/tear-off-ticket/TearOffTicket").then((m) => m.TearOffTicket),
    docs: () => import("@/specimens/tear-off-ticket/docs"),
  },
  "cookie-consent-pill": {
    meta: cookieConsentPillMeta,
    component: () =>
      import("@/specimens/cookie-consent-pill/CookieConsentPill").then((m) => m.CookieConsentPill),
    docs: () => import("@/specimens/cookie-consent-pill/docs"),
  },
  "drag-scrub-date-range": {
    meta: dragScrubDateRangeMeta,
    component: () =>
      import("@/specimens/drag-scrub-date-range/DragScrubDateRange").then(
        (m) => m.DragScrubDateRange
      ),
    docs: () => import("@/specimens/drag-scrub-date-range/docs"),
  },
  "voice-tape-dictation": {
    meta: voiceTapeDictationMeta,
    component: () =>
      import("@/specimens/voice-tape-dictation/VoiceTapeDictation").then(
        (m) => m.VoiceTapeDictation
      ),
    docs: () => import("@/specimens/voice-tape-dictation/docs"),
  },
  "swipe-to-archive-row": {
    meta: swipeToArchiveRowMeta,
    component: () =>
      import("@/specimens/swipe-to-archive-row/SwipeToArchiveRow").then(
        (m) => m.SwipeToArchiveRow
      ),
    docs: () => import("@/specimens/swipe-to-archive-row/docs"),
  },
  "spring-reorder-list": {
    meta: springReorderListMeta,
    component: () =>
      import("@/specimens/spring-reorder-list/SpringReorderList").then(
        (m) => m.SpringReorderList
      ),
    docs: () => import("@/specimens/spring-reorder-list/docs"),
  },
  "stacked-toast-deck": {
    meta: stackedToastDeckMeta,
    component: () =>
      import("@/specimens/stacked-toast-deck/StackedToastDeck").then(
        (m) => m.StackedToastDeck
      ),
    docs: () => import("@/specimens/stacked-toast-deck/docs"),
  },
  "magnetic-dropzone": {
    meta: magneticDropzoneMeta,
    component: () =>
      import("@/specimens/magnetic-dropzone/MagneticDropzone").then(
        (m) => m.MagneticDropzone
      ),
    docs: () => import("@/specimens/magnetic-dropzone/docs"),
  },
  "snap-detent-bottom-sheet": {
    meta: snapDetentBottomSheetMeta,
    component: () =>
      import("@/specimens/snap-detent-bottom-sheet/SnapDetentBottomSheet").then(
        (m) => m.SnapDetentBottomSheet
      ),
    docs: () => import("@/specimens/snap-detent-bottom-sheet/docs"),
  },
  "magnetic-split-pane": {
    meta: magneticSplitPaneMeta,
    component: () =>
      import("@/specimens/magnetic-split-pane/MagneticSplitPane").then(
        (m) => m.MagneticSplitPane
      ),
    docs: () => import("@/specimens/magnetic-split-pane/docs"),
  },
  "number-flow-odometer": {
    meta: numberFlowOdometerMeta,
    component: () =>
      import("@/specimens/number-flow-odometer/NumberFlowOdometer").then(
        (m) => m.NumberFlowOdometer
      ),
    docs: () => import("@/specimens/number-flow-odometer/docs"),
  },
  "fluid-text-unfold": {
    meta: fluidTextUnfoldMeta,
    component: () =>
      import("@/specimens/fluid-text-unfold/FluidTextUnfold").then(
        (m) => m.FluidTextUnfold
      ),
    docs: () => import("@/specimens/fluid-text-unfold/docs"),
  },
  "adaptive-media-grid": {
    meta: adaptiveMediaGridMeta,
    component: () =>
      import("@/specimens/adaptive-media-grid/AdaptiveMediaGrid").then(
        (m) => m.AdaptiveMediaGrid
      ),
    docs: () => import("@/specimens/adaptive-media-grid/docs"),
  },
  "redacted-ink-reveal": {
    meta: redactedInkRevealMeta,
    component: () =>
      import("@/specimens/redacted-ink-reveal/RedactedInkReveal").then(
        (m) => m.RedactedInkReveal
      ),
    docs: () => import("@/specimens/redacted-ink-reveal/docs"),
  },
  "ambient-weather-card": {
    meta: ambientWeatherCardMeta,
    component: () =>
      import("@/specimens/ambient-weather-card/AmbientWeatherCard").then(
        (m) => m.AmbientWeatherCard
      ),
    docs: () => import("@/specimens/ambient-weather-card/docs"),
  },
  "password-roll-input": {
    meta: passwordRollInputMeta,
    component: () =>
      import("@/specimens/password-roll-input/PasswordRollInput").then(
        (m) => m.PasswordRollInput
      ),
    docs: () => import("@/specimens/password-roll-input/docs"),
  },
} satisfies Record<string, SpecimenEntry>;

/** Registry key union — derived, never hand-maintained. */
export type SpecimenVisualId = keyof typeof SPECIMEN_REGISTRY;

/** Lightweight catalog shipped in the bench bundle, newest-first (reverse registry order). */
export const SPECIMENS: Specimen[] = Object.values(SPECIMEN_REGISTRY)
  .map((entry) => entry.meta)
  .reverse();

const docsCache = new Map<SpecimenVisualId, SpecimenDocs>();

export function isRegisteredSlug(slug: string): slug is SpecimenVisualId {
  return Object.hasOwn(SPECIMEN_REGISTRY, slug);
}

export function getCachedSpecimenDocs(slug: string): SpecimenDocs | null {
  if (!isRegisteredSlug(slug)) return null;
  return docsCache.get(slug) ?? null;
}

/** Lazy-loads and caches a specimen's Prompt + code chunk on demand. */
export async function loadSpecimenDocs(specimen: Specimen): Promise<SpecimenDocs | null> {
  if (!isRegisteredSlug(specimen.slug)) return null;

  const cached = docsCache.get(specimen.slug);
  if (cached) return cached;

  const mod = await SPECIMEN_REGISTRY[specimen.slug].docs();
  docsCache.set(specimen.slug, mod.docs);
  return mod.docs;
}
