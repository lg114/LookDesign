import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSpecimenBySlug, SPECIMENS } from "@/data/specimens";
import { LookDesignApp } from "@/components/LookDesignApp";

export function generateStaticParams() {
  return SPECIMENS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const specimen = getSpecimenBySlug(slug);
  if (!specimen) {
    return { title: "Specimen not found" };
  }

  const title = `${specimen.titleZh} / ${specimen.titleEn}`;
  const description =
    specimen.introEn ??
    specimen.introZh ??
    `${specimen.titleEn} — an interactive design specimen from LookDesign.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      siteName: "LookDesign",
    },
  };
}

export default async function SpecimenPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const found = getSpecimenBySlug(slug);
  if (!found) {
    notFound();
  }
  return <LookDesignApp initialSpecimenSlug={found.slug} />;
}
