"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";
import type {
  Specimen,
  SpecimenComponentProps,
  SpecimenVisualId,
} from "@/data/specimens";
import type { Locale } from "@/lib/i18n";

interface SpecimenPreviewProps {
  specimen: Specimen;
  /** Active display locale */
  locale?: Locale;
  /** Whether the demo is actively playing */
  playing: boolean;
  /** Whether interactive pointer controls inside the specimen are enabled */
  interactive?: boolean;
  /** Live tunable motion parameters keyed by SpecimenControl.key */
  params?: Record<string, number>;
  /** Large presentation mode inside detail modal */
  large?: boolean;
  /** Compact thumbnail mode (hides floating cursor labels to prevent overlap) */
  compact?: boolean;
}

function SpecimenChunkFallback() {
  return <div className="h-full w-full bg-[var(--bg-surface)]" aria-hidden="true" />;
}

/**
 * Code-split registry of authored specimens: one lazy chunk per `SpecimenVisualId`.
 * `Record` keeps this exhaustive so adding a visual id in `src/specimens/types.ts`
 * without registering a loader here is a compile-time error.
 */
const SPECIMEN_COMPONENTS: Record<
  SpecimenVisualId,
  ComponentType<SpecimenComponentProps>
> = {
  "tactile-ratchet-stepper": dynamic(
    () =>
      import("@/specimens/tactile-ratchet-stepper/TactileRatchetStepper").then(
        (m) => m.TactileRatchetStepper
      ),
    { loading: SpecimenChunkFallback }
  ),
  "optical-type-scale": dynamic(
    () =>
      import("@/specimens/optical-type-scale/OpticalTypeScale").then(
        (m) => m.OpticalTypeScale
      ),
    { loading: SpecimenChunkFallback }
  ),
  "bilingual-text-morph": dynamic(
    () =>
      import("@/specimens/bilingual-text-morph/BilingualTextMorph").then(
        (m) => m.BilingualTextMorph
      ),
    { loading: SpecimenChunkFallback }
  ),
};

/**
 * Dispatches a specimen to its authored interactive implementation.
 * Native specimens bypass CSS zoom so pointer capture & spring coordinates stay 1:1.
 */
export function SpecimenPreview({
  specimen,
  locale = "zh-CN",
  playing,
  interactive = true,
  params,
  large = false,
  compact = false,
}: SpecimenPreviewProps) {
  const Component = SPECIMEN_COMPONENTS[specimen.visualId];

  return (
    <Component
      locale={locale}
      playing={playing}
      interactive={interactive && !compact}
      params={params}
      large={large}
      compact={compact}
    />
  );
}
