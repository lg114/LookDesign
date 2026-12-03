import { meta as tactileRatchetStepperMeta } from "@/specimens/tactile-ratchet-stepper/meta";
import { meta as opticalTypeScaleMeta } from "@/specimens/optical-type-scale/meta";
import { meta as bilingualTextMorphMeta } from "@/specimens/bilingual-text-morph/meta";
import {
  hasAlignFirstProtocol,
  type DesignTokenSwatch,
  type Specimen,
  type SpecimenComponentProps,
  type SpecimenControl,
  type SpecimenDocs,
  type SpecimenVisualId,
} from "@/specimens/types";

export {
  hasAlignFirstProtocol,
  type DesignTokenSwatch,
  type Specimen,
  type SpecimenComponentProps,
  type SpecimenControl,
  type SpecimenDocs,
  type SpecimenVisualId,
};

/**
 * Lightweight catalog shipped in the initial bench bundle.
 * Heavy Prompt / SKILL.md bodies live in per-specimen `docs.ts` chunks loaded on demand.
 */
export const SPECIMENS: Specimen[] = [
  tactileRatchetStepperMeta,
  opticalTypeScaleMeta,
  bilingualTextMorphMeta,
];

const DOC_LOADERS: Record<SpecimenVisualId, () => Promise<{ docs: SpecimenDocs }>> = {
  "tactile-ratchet-stepper": () => import("@/specimens/tactile-ratchet-stepper/docs"),
  "optical-type-scale": () => import("@/specimens/optical-type-scale/docs"),
  "bilingual-text-morph": () => import("@/specimens/bilingual-text-morph/docs"),
};

const docsCache = new Map<SpecimenVisualId, SpecimenDocs>();

export function getSpecimenBySlug(slug: string): Specimen | undefined {
  return SPECIMENS.find((item) => item.slug === slug || item.id === slug);
}

export function getCachedSpecimenDocs(visualId: SpecimenVisualId): SpecimenDocs | null {
  return docsCache.get(visualId) ?? null;
}

/** Lazy-loads and caches a specimen's Prompt + SKILL.md chunk on demand. */
export async function loadSpecimenDocs(specimen: Specimen): Promise<SpecimenDocs | null> {
  const cached = docsCache.get(specimen.visualId);
  if (cached) return cached;

  if (specimen.prompt || specimen.skillMd) {
    const inlineDocs: SpecimenDocs = {
      prompt: specimen.prompt,
      skillMd: specimen.skillMd,
    };
    docsCache.set(specimen.visualId, inlineDocs);
    return inlineDocs;
  }

  const loader = DOC_LOADERS[specimen.visualId];
  if (!loader) return null;

  const mod = await loader();
  docsCache.set(specimen.visualId, mod.docs);
  return mod.docs;
}
