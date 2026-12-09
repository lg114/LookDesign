"use client";

import type { ComponentType } from "react";
import type { Specimen, SpecimenComponentProps, SpecimenVisualId } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";
import { TactileRatchetStepper } from "@/specimens/tactile-ratchet-stepper/TactileRatchetStepper";
import { ThemeEclipseToggle } from "@/specimens/theme-eclipse-toggle/ThemeEclipseToggle";
import { SpringTabPill } from "@/specimens/spring-tab-pill/SpringTabPill";
import { LikeBurst } from "@/specimens/like-burst/LikeBurst";
import { StackedCardDeck } from "@/specimens/stacked-card-deck/StackedCardDeck";
import { VariableWeightWave } from "@/specimens/variable-weight-wave/VariableWeightWave";
import { AccordionSplitDeck } from "@/specimens/accordion-split-deck/AccordionSplitDeck";
import { HoldLike } from "@/specimens/hold-like/HoldLike";
import { DisclosureAccordion } from "@/specimens/disclosure-accordion/DisclosureAccordion";
import { TextScrambleDecode } from "@/specimens/text-scramble-decode/TextScrambleDecode";
import { SpotlightTextReveal } from "@/specimens/spotlight-text-reveal/SpotlightTextReveal";
import { ProgressPagination } from "@/specimens/progress-pagination/ProgressPagination";
import { LiquidPullRefresh } from "@/specimens/liquid-pull-refresh/LiquidPullRefresh";
import { DynamicBentoGrid } from "@/specimens/dynamic-bento-grid/DynamicBentoGrid";
import { CollapsibleSidebar } from "@/specimens/collapsible-sidebar/CollapsibleSidebar";
import { PromptBox } from "@/specimens/prompt-box/PromptBox";
import { StreamingReply } from "@/specimens/streaming-reply/StreamingReply";

const SPECIMEN_COMPONENTS: Record<SpecimenVisualId, ComponentType<SpecimenComponentProps>> = {
  "tactile-ratchet-stepper": TactileRatchetStepper,
  "theme-eclipse-toggle": ThemeEclipseToggle,
  "spring-tab-pill": SpringTabPill,
  "like-burst": LikeBurst,
  "stacked-card-deck": StackedCardDeck,
  "variable-weight-wave": VariableWeightWave,
  "accordion-split-deck": AccordionSplitDeck,
  "hold-like": HoldLike,
  "disclosure-accordion": DisclosureAccordion,
  "text-scramble-decode": TextScrambleDecode,
  "spotlight-text-reveal": SpotlightTextReveal,
  "progress-pagination": ProgressPagination,
  "liquid-pull-refresh": LiquidPullRefresh,
  "dynamic-bento-grid": DynamicBentoGrid,
  "collapsible-sidebar": CollapsibleSidebar,
  "prompt-box": PromptBox,
  "streaming-reply": StreamingReply,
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
