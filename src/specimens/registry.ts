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
import { meta as anchoredToolbarPopoverMeta } from "@/specimens/anchored-toolbar-popover/meta";
import { meta as elasticVolumeSliderMeta } from "@/specimens/elastic-volume-slider/meta";
import { meta as drillDownCommandPaletteMeta } from "@/specimens/drill-down-command-palette/meta";
import { meta as magneticCompareCurtainMeta } from "@/specimens/magnetic-compare-curtain/meta";
import { meta as inlineDiffMorphMeta } from "@/specimens/inline-diff-morph/meta";
import { meta as tactileCheckboxMeta } from "@/specimens/tactile-checkbox/meta";
import { meta as flipLidTrashMeta } from "@/specimens/flip-lid-trash/meta";
import { meta as copyButtonMeta } from "@/specimens/copy-button/meta";
import { meta as skeletonRevealMeta } from "@/specimens/skeleton-reveal/meta";
import { meta as minimapTocRailMeta } from "@/specimens/minimap-toc-rail/meta";
import { meta as tagChipInputMeta } from "@/specimens/tag-chip-input/meta";
import { meta as inlineRenameMeta } from "@/specimens/inline-rename/meta";

interface SpecimenEntry {
  meta: Specimen;
  /** Live component; `next/dynamic` turns each import into its own chunk. */
  component: () => Promise<ComponentType<SpecimenComponentProps>>;
}

/**
 * Single source of truth for the specimen catalog.
 *
 * To add a specimen: create `src/specimens/<slug>/` with `meta.ts`, `prompt.md`,
 * standalone `<Name>.tsx`, and `Demo.tsx`, then add one entry below. No other
 * file needs editing — the catalog, component map, docs JSON endpoint, and
 * id union are all derived from this object.
 */
export const SPECIMEN_REGISTRY = {
  "tactile-ratchet-stepper": {
    meta: tactileRatchetStepperMeta,
    component: () => import("@/specimens/tactile-ratchet-stepper/Demo").then((m) => m.Demo),
  },
  "theme-eclipse-toggle": {
    meta: themeEclipseToggleMeta,
    component: () => import("@/specimens/theme-eclipse-toggle/Demo").then((m) => m.Demo),
  },
  "spring-tab-pill": {
    meta: springTabPillMeta,
    component: () => import("@/specimens/spring-tab-pill/Demo").then((m) => m.Demo),
  },
  "like-burst": {
    meta: likeBurstMeta,
    component: () => import("@/specimens/like-burst/Demo").then((m) => m.Demo),
  },
  "stacked-card-deck": {
    meta: stackedCardDeckMeta,
    component: () => import("@/specimens/stacked-card-deck/Demo").then((m) => m.Demo),
  },
  "variable-weight-wave": {
    meta: variableWeightWaveMeta,
    component: () => import("@/specimens/variable-weight-wave/Demo").then((m) => m.Demo),
  },
  "accordion-split-deck": {
    meta: accordionSplitDeckMeta,
    component: () => import("@/specimens/accordion-split-deck/Demo").then((m) => m.Demo),
  },
  "hold-like": {
    meta: holdLikeMeta,
    component: () => import("@/specimens/hold-like/Demo").then((m) => m.Demo),
  },
  "disclosure-accordion": {
    meta: disclosureAccordionMeta,
    component: () => import("@/specimens/disclosure-accordion/Demo").then((m) => m.Demo),
  },
  "text-scramble-decode": {
    meta: textScrambleDecodeMeta,
    component: () => import("@/specimens/text-scramble-decode/Demo").then((m) => m.Demo),
  },
  "spotlight-text-reveal": {
    meta: spotlightTextRevealMeta,
    component: () => import("@/specimens/spotlight-text-reveal/Demo").then((m) => m.Demo),
  },
  "progress-pagination": {
    meta: progressPaginationMeta,
    component: () => import("@/specimens/progress-pagination/Demo").then((m) => m.Demo),
  },
  "liquid-pull-refresh": {
    meta: liquidPullRefreshMeta,
    component: () => import("@/specimens/liquid-pull-refresh/Demo").then((m) => m.Demo),
  },
  "dynamic-bento-grid": {
    meta: dynamicBentoGridMeta,
    component: () => import("@/specimens/dynamic-bento-grid/Demo").then((m) => m.Demo),
  },
  "collapsible-sidebar": {
    meta: collapsibleSidebarMeta,
    component: () => import("@/specimens/collapsible-sidebar/Demo").then((m) => m.Demo),
  },
  "prompt-box": {
    meta: promptBoxMeta,
    component: () => import("@/specimens/prompt-box/Demo").then((m) => m.Demo),
  },
  "streaming-reply": {
    meta: streamingReplyMeta,
    component: () => import("@/specimens/streaming-reply/Demo").then((m) => m.Demo),
  },
  "hold-to-confirm": {
    meta: holdToConfirmMeta,
    component: () => import("@/specimens/hold-to-confirm/Demo").then((m) => m.Demo),
  },
  "otp-input": {
    meta: otpInputMeta,
    component: () => import("@/specimens/otp-input/Demo").then((m) => m.Demo),
  },
  "word-roll": {
    meta: wordRollMeta,
    component: () => import("@/specimens/word-roll/Demo").then((m) => m.Demo),
  },
  "morphing-action-pill": {
    meta: morphingActionPillMeta,
    component: () => import("@/specimens/morphing-action-pill/Demo").then((m) => m.Demo),
  },
  "depth-focus-rail": {
    meta: depthFocusRailMeta,
    component: () => import("@/specimens/depth-focus-rail/Demo").then((m) => m.Demo),
  },
  "view-mode-morph": {
    meta: viewModeMorphMeta,
    component: () => import("@/specimens/view-mode-morph/Demo").then((m) => m.Demo),
  },
  "ink-highlight-sweep": {
    meta: inkHighlightSweepMeta,
    component: () => import("@/specimens/ink-highlight-sweep/Demo").then((m) => m.Demo),
  },
  "directional-letter-roll": {
    meta: directionalLetterRollMeta,
    component: () => import("@/specimens/directional-letter-roll/Demo").then((m) => m.Demo),
  },
  "shared-bounds-grid-zoom": {
    meta: sharedBoundsGridZoomMeta,
    component: () => import("@/specimens/shared-bounds-grid-zoom/Demo").then((m) => m.Demo),
  },
  "elastic-pill-switch": {
    meta: elasticPillSwitchMeta,
    component: () => import("@/specimens/elastic-pill-switch/Demo").then((m) => m.Demo),
  },
  "tear-off-ticket": {
    meta: tearOffTicketMeta,
    component: () => import("@/specimens/tear-off-ticket/Demo").then((m) => m.Demo),
  },
  "cookie-consent-pill": {
    meta: cookieConsentPillMeta,
    component: () => import("@/specimens/cookie-consent-pill/Demo").then((m) => m.Demo),
  },
  "drag-scrub-date-range": {
    meta: dragScrubDateRangeMeta,
    component: () => import("@/specimens/drag-scrub-date-range/Demo").then((m) => m.Demo),
  },
  "voice-tape-dictation": {
    meta: voiceTapeDictationMeta,
    component: () => import("@/specimens/voice-tape-dictation/Demo").then((m) => m.Demo),
  },
  "swipe-to-archive-row": {
    meta: swipeToArchiveRowMeta,
    component: () => import("@/specimens/swipe-to-archive-row/Demo").then((m) => m.Demo),
  },
  "spring-reorder-list": {
    meta: springReorderListMeta,
    component: () => import("@/specimens/spring-reorder-list/Demo").then((m) => m.Demo),
  },
  "stacked-toast-deck": {
    meta: stackedToastDeckMeta,
    component: () => import("@/specimens/stacked-toast-deck/Demo").then((m) => m.Demo),
  },
  "magnetic-dropzone": {
    meta: magneticDropzoneMeta,
    component: () => import("@/specimens/magnetic-dropzone/Demo").then((m) => m.Demo),
  },
  "snap-detent-bottom-sheet": {
    meta: snapDetentBottomSheetMeta,
    component: () => import("@/specimens/snap-detent-bottom-sheet/Demo").then((m) => m.Demo),
  },
  "magnetic-split-pane": {
    meta: magneticSplitPaneMeta,
    component: () => import("@/specimens/magnetic-split-pane/Demo").then((m) => m.Demo),
  },
  "number-flow-odometer": {
    meta: numberFlowOdometerMeta,
    component: () => import("@/specimens/number-flow-odometer/Demo").then((m) => m.Demo),
  },
  "fluid-text-unfold": {
    meta: fluidTextUnfoldMeta,
    component: () => import("@/specimens/fluid-text-unfold/Demo").then((m) => m.Demo),
  },
  "adaptive-media-grid": {
    meta: adaptiveMediaGridMeta,
    component: () => import("@/specimens/adaptive-media-grid/Demo").then((m) => m.Demo),
  },
  "redacted-ink-reveal": {
    meta: redactedInkRevealMeta,
    component: () => import("@/specimens/redacted-ink-reveal/Demo").then((m) => m.Demo),
  },
  "ambient-weather-card": {
    meta: ambientWeatherCardMeta,
    component: () => import("@/specimens/ambient-weather-card/Demo").then((m) => m.Demo),
  },
  "password-roll-input": {
    meta: passwordRollInputMeta,
    component: () => import("@/specimens/password-roll-input/Demo").then((m) => m.Demo),
  },
  "anchored-toolbar-popover": {
    meta: anchoredToolbarPopoverMeta,
    component: () => import("@/specimens/anchored-toolbar-popover/Demo").then((m) => m.Demo),
  },
  "elastic-volume-slider": {
    meta: elasticVolumeSliderMeta,
    component: () => import("@/specimens/elastic-volume-slider/Demo").then((m) => m.Demo),
  },
  "drill-down-command-palette": {
    meta: drillDownCommandPaletteMeta,
    component: () => import("@/specimens/drill-down-command-palette/Demo").then((m) => m.Demo),
  },
  "magnetic-compare-curtain": {
    meta: magneticCompareCurtainMeta,
    component: () => import("@/specimens/magnetic-compare-curtain/Demo").then((m) => m.Demo),
  },
  "inline-diff-morph": {
    meta: inlineDiffMorphMeta,
    component: () => import("@/specimens/inline-diff-morph/Demo").then((m) => m.Demo),
  },
  "tactile-checkbox": {
    meta: tactileCheckboxMeta,
    component: () => import("@/specimens/tactile-checkbox/Demo").then((m) => m.Demo),
  },
  "flip-lid-trash": {
    meta: flipLidTrashMeta,
    component: () => import("@/specimens/flip-lid-trash/Demo").then((m) => m.Demo),
  },
  "copy-button": {
    meta: copyButtonMeta,
    component: () => import("@/specimens/copy-button/Demo").then((m) => m.Demo),
  },
  "skeleton-reveal": {
    meta: skeletonRevealMeta,
    component: () => import("@/specimens/skeleton-reveal/Demo").then((m) => m.Demo),
  },
  "minimap-toc-rail": {
    meta: minimapTocRailMeta,
    component: () => import("@/specimens/minimap-toc-rail/Demo").then((m) => m.Demo),
  },
  "tag-chip-input": {
    meta: tagChipInputMeta,
    component: () => import("@/specimens/tag-chip-input/Demo").then((m) => m.Demo),
  },
  "inline-rename": {
    meta: inlineRenameMeta,
    component: () => import("@/specimens/inline-rename/Demo").then((m) => m.Demo),
  },
} satisfies Record<string, SpecimenEntry>;

/** Registry key union — derived, never hand-maintained. */
export type SpecimenVisualId = keyof typeof SPECIMEN_REGISTRY;

// Opening standard cards chosen so the newest specimen leads at slot 0 with balanced tonal contrast
const CURATED_STANDARD_TOP: readonly SpecimenVisualId[] = [
  "inline-rename",
  "tag-chip-input",
  "ambient-weather-card",
  "inline-diff-morph",
  "elastic-volume-slider",
  "minimap-toc-rail",
  "progress-pagination",
  "drill-down-command-palette",
];

// Featured 2-column cards placed at exact 4-col slots (Rows 1 C, 3 C, 5 R, 7 L, 9 C).
// Total grid cells = 55 + 5 = 60, dividing cleanly by 2, 3, 4, and 5 columns with zero orphan gaps.
const FEATURED_SLOTS: ReadonlyArray<readonly [number, SpecimenVisualId]> = [
  [1, "magnetic-compare-curtain"],
  [8, "magnetic-split-pane"],
  [16, "variable-weight-wave"],
  [21, "prompt-box"],
  [29, "depth-focus-rail"],
];

/** Lightweight catalog shipped in the bench bundle with full-page editorial bento pacing. */
export const SPECIMENS: Specimen[] = (() => {
  const bySlug = new Map(
    Object.values(SPECIMEN_REGISTRY).map((entry) => [entry.meta.slug, entry.meta])
  );
  const featuredSet = new Set<string>(FEATURED_SLOTS.map(([, slug]) => slug));
  const curatedRank = new Map<string, number>(
    CURATED_STANDARD_TOP.map((slug, idx) => [slug, idx])
  );

  const newestFirst = Object.values(SPECIMEN_REGISTRY)
    .map((entry) => entry.meta)
    .reverse();

  const curatedStd: Specimen[] = [];
  const restStd: Specimen[] = [];
  for (const item of newestFirst) {
    if (featuredSet.has(item.slug)) continue;
    if (curatedRank.has(item.slug)) curatedStd.push(item);
    else restStd.push(item);
  }
  curatedStd.sort((a, b) => (curatedRank.get(a.slug) ?? 0) - (curatedRank.get(b.slug) ?? 0));

  const pool = [...curatedStd, ...restStd];
  const slotMap = new Map<number, SpecimenVisualId>(FEATURED_SLOTS);
  const total = newestFirst.length;
  const result: Specimen[] = [];
  let cursor = 0;

  for (let i = 0; i < total; i++) {
    const featuredSlug = slotMap.get(i);
    const featuredMeta = featuredSlug ? bySlug.get(featuredSlug) : undefined;
    if (featuredMeta) {
      result.push(featuredMeta);
    } else if (cursor < pool.length) {
      result.push(pool[cursor++]);
    }
  }
  return result;
})();

const docsCache = new Map<SpecimenVisualId, SpecimenDocs>();
const docsInFlight = new Map<SpecimenVisualId, Promise<SpecimenDocs | null>>();

export function isRegisteredSlug(slug: string): slug is SpecimenVisualId {
  return Object.hasOwn(SPECIMEN_REGISTRY, slug);
}

export function getCachedSpecimenDocs(slug: string): SpecimenDocs | null {
  if (!isRegisteredSlug(slug)) return null;
  return docsCache.get(slug) ?? null;
}

/** Lazy-loads and caches a specimen's Prompt + standalone code on demand. */
export async function loadSpecimenDocs(specimen: Specimen): Promise<SpecimenDocs | null> {
  const { slug } = specimen;
  if (!isRegisteredSlug(slug)) return null;

  const cached = docsCache.get(slug);
  if (cached) return cached;

  const pending = docsInFlight.get(slug);
  if (pending) return pending;

  const req = fetch(`/specimens/${slug}/docs.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      return (await res.json()) as SpecimenDocs;
    })
    .then((docs) => {
      if (docs && (typeof docs.prompt === "string" || typeof docs.code === "string")) {
        docsCache.set(slug, docs);
        return docs;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      docsInFlight.delete(slug);
    });

  docsInFlight.set(slug, req);
  return req;
}
