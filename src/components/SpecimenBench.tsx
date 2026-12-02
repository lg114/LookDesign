"use client";

import React from "react";
import type { Specimen } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { MorphLabel } from "@/components/MorphLabel";

interface SpecimenBenchProps {
  specimens: Specimen[];
  locale: Locale;
  activeVideoId: string | null;
  hiddenCardId: string | null;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}

/**
 * Sparse breathing interactive specimen bench.
 * The card is the exhibit. Opening it flies that same card to center.
 */
export function SpecimenBench({
  specimens,
  locale,
  activeVideoId,
  hiddenCardId,
  registerCard,
  onCardEnter,
  onCardLeave,
  onOpenSpecimen,
}: SpecimenBenchProps) {
  const isSingle = specimens.length === 1;

  const gridClass = isSingle
    ? "mx-auto grid w-full max-w-[680px] grid-cols-1"
    : specimens.length === 2
      ? "mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-8 md:grid-cols-2 lg:gap-10"
      : "grid w-full grid-cols-1 gap-8 md:grid-cols-2 xl:gap-10 2xl:grid-cols-3";

  return (
    <div className={gridClass}>
      {specimens.map((specimen, idx) => {
        const isPlaying = activeVideoId === specimen.id;
        const isHiddenDuringExpand = hiddenCardId === specimen.id;

        const openWithRect = (invoker: HTMLElement | null, mediaNode: HTMLElement | null) => {
          const target = mediaNode ?? invoker;
          if (!target) return;
          onOpenSpecimen(specimen, target.getBoundingClientRect(), invoker);
        };

        return (
          <article
            key={specimen.id}
            ref={(node) => registerCard(specimen.id, node)}
            onMouseEnter={() => {
              if (specimen.hasVideo) onCardEnter(specimen.id);
            }}
            onMouseLeave={() => {
              if (specimen.hasVideo) onCardLeave(specimen.id);
            }}
            className="group flex flex-col"
            style={{
              viewTransitionName: isHiddenDuringExpand ? undefined : `bench-card-${specimen.id}`,
            }}
          >
            <div
              data-specimen-media
              data-testid={`bench-card-${specimen.id}`}
              onClick={(e) => {
                openWithRect(
                  e.currentTarget.closest("article")?.querySelector("a") ?? null,
                  e.currentTarget
                );
              }}
              className="relative w-full cursor-pointer overflow-hidden rounded-[14px] border border-[var(--hairline-card)] bg-[var(--bg-surface)] transition-colors duration-150 group-hover:border-[var(--hairline-hover)]"
              style={{
                aspectRatio: `${specimen.aspectRatio}`,
                opacity: isHiddenDuringExpand ? 0 : 1,
              }}
            >
              <div className="pointer-events-none h-full w-full">
                <SpecimenPreview
                  specimen={specimen}
                  locale={locale}
                  playing={isPlaying}
                  interactive={false}
                />
              </div>
            </div>

            <div className="mt-3.5 px-0.5">
              <a
                href={`/s/${specimen.slug}`}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                    return;
                  }
                  e.preventDefault();
                  const mediaBox =
                    e.currentTarget
                      .closest("article")
                      ?.querySelector<HTMLElement>("[data-specimen-media]") ?? null;
                  openWithRect(e.currentTarget, mediaBox);
                }}
                className="block truncate rounded-[4px] text-[14.5px] leading-[1.4] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-80"
              >
                <MorphLabel
                  zh={specimen.titleZh}
                  en={specimen.titleEn}
                  lang={locale}
                  easeWidth={false}
                  delayMs={idx * 25}
                />
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function SpecimenBenchSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading specimens"
      className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-8 md:grid-cols-2 lg:gap-10"
    >
      {[1.25, 1.25].map((ratio, idx) => (
        <div key={idx}>
          <div
            className="skeleton-surface w-full rounded-[14px] border border-[var(--hairline-card)]"
            style={{ aspectRatio: `${ratio}` }}
          />
          <div className="mt-3.5">
            <div className="skeleton-surface h-4 w-48 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
