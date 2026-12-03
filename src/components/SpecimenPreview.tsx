"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";
import type { Specimen, SpecimenComponentProps, SpecimenVisualId } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";

const loading = () => <div className="h-full w-full bg-[var(--bg-surface)]" aria-hidden="true" />;

const SPECIMEN_COMPONENTS: Record<SpecimenVisualId, ComponentType<SpecimenComponentProps>> = {
  "tactile-ratchet-stepper": dynamic(() => import("@/specimens/tactile-ratchet-stepper/TactileRatchetStepper").then((m) => m.TactileRatchetStepper), { loading }),
  "optical-type-scale": dynamic(() => import("@/specimens/optical-type-scale/OpticalTypeScale").then((m) => m.OpticalTypeScale), { loading }),
  "bilingual-text-morph": dynamic(() => import("@/specimens/bilingual-text-morph/BilingualTextMorph").then((m) => m.BilingualTextMorph), { loading }),
};

export function SpecimenPreview({
  specimen,
  locale = "zh-CN",
  playing,
  interactive = true,
  params,
  large = false,
  compact = false,
}: {
  specimen: Specimen;
  locale?: Locale;
  playing: boolean;
  interactive?: boolean;
  params?: Record<string, number>;
  large?: boolean;
  compact?: boolean;
}) {
  const Component = SPECIMEN_COMPONENTS[specimen.visualId];
  return <Component locale={locale} playing={playing} interactive={interactive && !compact} params={params} large={large} compact={compact} />;
}
