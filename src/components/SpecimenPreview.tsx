"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import {
  SPECIMEN_REGISTRY,
  isRegisteredSlug,
  type Specimen,
  type SpecimenComponentProps,
  type SpecimenVisualId,
} from "@/data/specimens";
import type { Locale } from "@/lib/i18n";

function SpecimenStageFallback() {
  return <div aria-hidden="true" className="h-full w-full" />;
}

/**
 * One `next/dynamic` wrapper per registry entry. The import lives in
 * `registry.ts`, so each specimen still lands in its own chunk and this file
 * never needs editing when a specimen is added or removed.
 */
const SPECIMEN_COMPONENTS = Object.fromEntries(
  (Object.keys(SPECIMEN_REGISTRY) as SpecimenVisualId[]).map((slug) => [
    slug,
    dynamic(SPECIMEN_REGISTRY[slug].component, {
      ssr: false,
      loading: SpecimenStageFallback,
    }),
  ])
) as Record<SpecimenVisualId, ComponentType<SpecimenComponentProps>>;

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
  if (!isRegisteredSlug(specimen.slug)) return null;
  const Component = SPECIMEN_COMPONENTS[specimen.slug];
  return <Component locale={locale} playing={playing} interactive={interactive} />;
}
