"use client";

import type { ReactElement } from "react";
import type { Specimen, SpecimenVisualId } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";
import { TactileRatchetStepper } from "@/components/specimens/TactileRatchetStepper";
import { OpticalTypeScale } from "@/components/specimens/OpticalTypeScale";
import { BilingualTextMorph } from "@/components/specimens/BilingualTextMorph";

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

/** Props every authored specimen renderer receives. */
interface SpecimenRendererProps {
  specimen: Specimen;
  locale: Locale;
  playing: boolean;
  interactive: boolean;
  params?: Record<string, number>;
  large: boolean;
  compact: boolean;
}

/**
 * Registry of authored specimens: one entry per `SpecimenVisualId`.
 * `Record` keeps this exhaustive, so adding a visual id in `specimens.ts` without
 * wiring a renderer here is a compile-time error — new specimens only touch data + one line.
 */
const SPECIMEN_RENDERERS: Record<
  SpecimenVisualId,
  (props: SpecimenRendererProps) => ReactElement
> = {
  "tactile-ratchet-stepper": (props) => (
    <TactileRatchetStepper
      interactive={props.interactive}
      large={props.large}
      playing={props.playing}
      compact={props.compact}
      params={props.params}
    />
  ),
  "optical-type-scale": (props) => (
    <OpticalTypeScale
      interactive={props.interactive}
      large={props.large}
      playing={props.playing}
      compact={props.compact}
      locale={props.locale}
      params={props.params}
    />
  ),
  "bilingual-text-morph": (props) => (
    <BilingualTextMorph
      interactive={props.interactive}
      large={props.large}
      playing={props.playing}
      compact={props.compact}
      params={props.params}
    />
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
  const Renderer = SPECIMEN_RENDERERS[specimen.visualId];

  return (
    <Renderer
      specimen={specimen}
      locale={locale}
      playing={playing}
      interactive={interactive && !compact}
      params={params}
      large={large}
      compact={compact}
    />
  );
}
