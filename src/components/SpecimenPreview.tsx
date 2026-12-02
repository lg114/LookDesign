"use client";

import type { Specimen } from "@/data/specimens";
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
  switch (specimen.visualId) {
    case "tactile-ratchet-stepper":
      return (
        <TactileRatchetStepper
          interactive={interactive && !compact}
          large={large}
          playing={playing}
          compact={compact}
          params={params}
        />
      );
    case "optical-type-scale":
      return (
        <OpticalTypeScale
          interactive={interactive && !compact}
          large={large}
          playing={playing}
          compact={compact}
          locale={locale}
          params={params}
        />
      );
    case "bilingual-text-morph":
      return (
        <BilingualTextMorph
          interactive={interactive && !compact}
          large={large}
          playing={playing}
          compact={compact}
          params={params}
        />
      );
  }

  return null;
}
