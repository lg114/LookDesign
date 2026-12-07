"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";
import type { Specimen, SpecimenComponentProps, SpecimenVisualId } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";

const loading = () => <div className="h-full w-full bg-card" aria-hidden="true" />;

const SPECIMEN_COMPONENTS: Record<SpecimenVisualId, ComponentType<SpecimenComponentProps>> = {
  "tactile-ratchet-stepper": dynamic(() => import("@/specimens/tactile-ratchet-stepper/TactileRatchetStepper").then((m) => m.TactileRatchetStepper), { loading }),
  "theme-eclipse-toggle": dynamic(() => import("@/specimens/theme-eclipse-toggle/ThemeEclipseToggle").then((m) => m.ThemeEclipseToggle), { loading }),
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
