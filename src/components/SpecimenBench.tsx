"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Bookmark, Heart, Maximize2 } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { MorphLabel } from "@/components/MorphLabel";

/** Spec 2.1 breakpoints: <640:1 · 640–959:2 · 960–1279:3 · 1280–1919:4 · ≥1920:5 */
function getColumnCount(width: number): number {
  if (width >= 1920) return 5;
  if (width >= 1280) return 4;
  if (width >= 960) return 3;
  if (width >= 640) return 2;
  return 1;
}

function useResponsiveColumns(): number {
  const [cols, setCols] = useState(4); // SSR default; corrected on mount

  useEffect(() => {
    const update = () => setCols(getColumnCount(window.innerWidth));
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
}

/**
 * Row-first shortest-column balancing algorithm (JS masonry, never CSS column-count):
 * - Preserves left-to-right reading order for the newest/top items.
 * - Heights are pre-computed from `aspectRatio` plus a caption allowance, so no
 *   DOM measurement pass is needed and appending items never re-orders existing cards.
 */
function distributeToShortestColumns<T extends { aspectRatio: number }>(
  items: T[],
  colCount: number
): T[][] {
  const columns: T[][] = Array.from({ length: colCount }, () => []);
  const heights = new Array<number>(colCount).fill(0);

  for (const item of items) {
    let shortestIdx = 0;
    for (let i = 1; i < colCount; i++) {
      if (heights[i] < heights[shortestIdx]) shortestIdx = i;
    }
    columns[shortestIdx].push(item);
    heights[shortestIdx] += 1 / item.aspectRatio + 0.16; // + caption band
  }

  return columns;
}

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
 * Masonry Specimen Bench:
 * - Row-first shortest-column waterfall so newest specimens stay left-to-right on top.
 * - Live canvases: hovering a video specimen runs its motion on the bench itself.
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
  const responsiveCols = useResponsiveColumns();
  // Never leave empty columns behind while the archive is still small.
  const colCount = Math.max(1, Math.min(responsiveCols, specimens.length));
  const columns = useMemo(
    () => distributeToShortestColumns(specimens, colCount),
    [specimens, colCount]
  );

  // Original (pre-masonry) reading order, used for the bilingual label stagger.
  const orderIndex = useMemo(
    () => new Map(specimens.map((specimen, index) => [specimen.id, index])),
    [specimens]
  );

  // Few specimens: cap the wall width so cards stay in the ~360–440px optical range;
  // 4+ specimens spread across the full container (which widens to 2240px at ≥1920).
  const widthClass =
    specimens.length === 1
      ? "mx-auto w-full max-w-[680px]"
      : specimens.length <= 3
        ? "mx-auto w-full max-w-[1320px]"
        : "w-full";

  const gapX =
    colCount >= 5
      ? "gap-6"
      : colCount === 4
        ? "gap-5"
        : colCount === 3
          ? "gap-[18px]"
          : colCount === 2
            ? "gap-4"
            : "gap-3";

  return (
    <div
      className={`grid items-start ${widthClass} ${gapX}`}
      style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
    >
      {columns.map((colItems, colIdx) => (
        <div key={colIdx} className="flex flex-col gap-7">
          {colItems.map((specimen) => {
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
                {/* Preview Canvas — clicking anywhere on the media opens the Focused Stage */}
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
                      delayMs={(orderIndex.get(specimen.id) ?? 0) * 25}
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
      ))}
    </div>
  );
}
