"use client";

import React from "react";
import { Bookmark, Heart, Maximize2 } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { MorphLabel } from "@/components/MorphLabel";

interface SpecimenBenchProps {
  specimens: Specimen[];
  locale: Locale;
  activeVideoId: string | null;
  hiddenCardId: string | null;
  isLiked: (id: string) => boolean;
  onToggleLike: (id: string) => void;
  isSaved: (id: string) => boolean;
  onToggleSave: (id: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}

/**
 * Sparse Breathing Interactive Specimen Bench:
 * - Replaces dense 4-column thumbnail walls with generous 2-col (or centered 1-card) live canvases
 *   where components can be touched directly on the bench or expanded into the focused stage.
 * - Zero divider lines, zero counters, zero archive IDs, zero visual clutter.
 */
export function SpecimenBench({
  specimens,
  locale,
  activeVideoId,
  hiddenCardId,
  isLiked,
  onToggleLike,
  isSaved,
  onToggleSave,
  registerCard,
  onCardEnter,
  onCardLeave,
  onOpenSpecimen,
}: SpecimenBenchProps) {
  const t = MESSAGES[locale];
  const isSingle = specimens.length === 1;

  const gridClass = isSingle
    ? "mx-auto grid w-full max-w-[680px] grid-cols-1"
    : specimens.length === 2
      ? "mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-8 md:grid-cols-2 lg:gap-10"
      : "grid w-full grid-cols-1 gap-8 md:grid-cols-2 xl:gap-10 2xl:grid-cols-3";

  return (
    <div className={gridClass}>
      {specimens.map((specimen, idx) => {
        const liked = isLiked(specimen.id);
        const saved = isSaved(specimen.id);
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
            {/* Preview Bench Canvas — clicking anywhere on the card opens the Focused Stage */}
            <div
              data-specimen-media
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

            {/* Minimal Single-Line Bench Caption (zero counters, zero IDs) */}
            <div className="mt-3.5 flex items-center justify-between gap-3 px-0.5">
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
                className="min-w-0 flex-1 truncate rounded-[4px] text-[14.5px] leading-[1.4] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-80"
              >
                <MorphLabel
                  zh={specimen.titleZh}
                  en={specimen.titleEn}
                  lang={locale}
                  easeWidth={false}
                  delayMs={idx * 25}
                />
              </a>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleLike(specimen.id)}
                  aria-label={t.likesLabel}
                  title={t.likesLabel}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-all duration-150 ${
                    liked
                      ? "text-[var(--state-liked)] opacity-100"
                      : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--state-liked)]"
                  }`}
                >
                  <Heart
                    className="h-[14px] w-[14px]"
                    strokeWidth={1.65}
                    fill={liked ? "currentColor" : "none"}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onToggleSave(specimen.id)}
                  aria-label={saved ? t.saved : t.save}
                  title={saved ? t.saved : t.save}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-all duration-150 ${
                    saved
                      ? "text-[var(--accent-cobalt)] opacity-100"
                      : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Bookmark
                    className="h-[14px] w-[14px]"
                    strokeWidth={1.65}
                    fill={saved ? "currentColor" : "none"}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    const mediaBox =
                      e.currentTarget
                        .closest("article")
                        ?.querySelector<HTMLElement>("[data-specimen-media]") ?? null;
                    openWithRect(e.currentTarget, mediaBox);
                  }}
                  aria-label={t.expandStage}
                  title={t.expandStage}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-muted)] opacity-0 transition-all duration-150 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink-primary)]"
                >
                  <Maximize2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.65} aria-hidden="true" />
                </button>
              </div>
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
