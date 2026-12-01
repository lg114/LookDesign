import { notFound } from "next/navigation";
import { getSpecimenBySlug, SPECIMENS } from "@/data/specimens";
import { LookDesignApp } from "@/components/LookDesignApp";

export function generateStaticParams() {
  return SPECIMENS.map((s) => ({ slug: s.slug }));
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
