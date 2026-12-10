"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { Specimen, SpecimenComponentProps, SpecimenVisualId } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";

function SpecimenStageFallback() {
  return <div aria-hidden="true" className="h-full w-full" />;
}

const SPECIMEN_COMPONENTS: Record<SpecimenVisualId, ComponentType<SpecimenComponentProps>> = {
  "tactile-ratchet-stepper": dynamic(
    () =>
      import("@/specimens/tactile-ratchet-stepper/TactileRatchetStepper").then(
        (m) => m.TactileRatchetStepper
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "theme-eclipse-toggle": dynamic(
    () =>
      import("@/specimens/theme-eclipse-toggle/ThemeEclipseToggle").then(
        (m) => m.ThemeEclipseToggle
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "spring-tab-pill": dynamic(
    () => import("@/specimens/spring-tab-pill/SpringTabPill").then((m) => m.SpringTabPill),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "like-burst": dynamic(
    () => import("@/specimens/like-burst/LikeBurst").then((m) => m.LikeBurst),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "stacked-card-deck": dynamic(
    () => import("@/specimens/stacked-card-deck/StackedCardDeck").then((m) => m.StackedCardDeck),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "variable-weight-wave": dynamic(
    () =>
      import("@/specimens/variable-weight-wave/VariableWeightWave").then(
        (m) => m.VariableWeightWave
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "accordion-split-deck": dynamic(
    () =>
      import("@/specimens/accordion-split-deck/AccordionSplitDeck").then(
        (m) => m.AccordionSplitDeck
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "hold-like": dynamic(
    () => import("@/specimens/hold-like/HoldLike").then((m) => m.HoldLike),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "disclosure-accordion": dynamic(
    () =>
      import("@/specimens/disclosure-accordion/DisclosureAccordion").then(
        (m) => m.DisclosureAccordion
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "text-scramble-decode": dynamic(
    () =>
      import("@/specimens/text-scramble-decode/TextScrambleDecode").then(
        (m) => m.TextScrambleDecode
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "spotlight-text-reveal": dynamic(
    () =>
      import("@/specimens/spotlight-text-reveal/SpotlightTextReveal").then(
        (m) => m.SpotlightTextReveal
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "progress-pagination": dynamic(
    () =>
      import("@/specimens/progress-pagination/ProgressPagination").then(
        (m) => m.ProgressPagination
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "liquid-pull-refresh": dynamic(
    () =>
      import("@/specimens/liquid-pull-refresh/LiquidPullRefresh").then(
        (m) => m.LiquidPullRefresh
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "dynamic-bento-grid": dynamic(
    () => import("@/specimens/dynamic-bento-grid/DynamicBentoGrid").then((m) => m.DynamicBentoGrid),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "collapsible-sidebar": dynamic(
    () =>
      import("@/specimens/collapsible-sidebar/CollapsibleSidebar").then(
        (m) => m.CollapsibleSidebar
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "prompt-box": dynamic(
    () => import("@/specimens/prompt-box/PromptBox").then((m) => m.PromptBox),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "streaming-reply": dynamic(
    () => import("@/specimens/streaming-reply/StreamingReply").then((m) => m.StreamingReply),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "hold-to-confirm": dynamic(
    () => import("@/specimens/hold-to-confirm/HoldToConfirm").then((m) => m.HoldToConfirm),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "otp-input": dynamic(
    () => import("@/specimens/otp-input/OTPInput").then((m) => m.OTPInput),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "word-roll": dynamic(
    () => import("@/specimens/word-roll/WordRoll").then((m) => m.WordRoll),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "morphing-action-pill": dynamic(
    () =>
      import("@/specimens/morphing-action-pill/MorphingActionPill").then(
        (m) => m.MorphingActionPill
      ),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "depth-focus-rail": dynamic(
    () =>
      import("@/specimens/depth-focus-rail/DepthFocusRail").then((m) => m.DepthFocusRail),
    { ssr: false, loading: SpecimenStageFallback }
  ),
  "mini-bar-morph": dynamic(
    () => import("@/specimens/mini-bar-morph/MiniBarMorph").then((m) => m.MiniBarMorph),
    { ssr: false, loading: SpecimenStageFallback }
  ),
};

export function SpecimenPreview({
  specimen,
  locale = "en-US",
  playing,
  interactive = true,
}: {
  specimen: Specimen;
  locale?: Locale;
  playing: boolean;
  interactive?: boolean;
}) {
  const Component = SPECIMEN_COMPONENTS[specimen.visualId];
  return <Component locale={locale} playing={playing} interactive={interactive} />;
}
