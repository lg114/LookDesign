"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Bookmark, Heart } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";

function getColumnCount(width: number): number {
  if (width >= 1920) return 5;
  if (width >= 1280) return 4;
  if (width >= 960) return 3;
  if (width >= 640) return 2;
  return 1;
}

export function useResponsiveColumns(): number {
  const [cols, setCols] = useState(4);

  useEffect(() => {
    const update = () => setCols(getColumnCount(window.innerWidth));
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
}

/**
 * Row-first shortest-column balancing algorithm:
 * Preserves left-to-right reading order for newest/top items and prevents
 * column jumping when additional pages load.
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
      if (heights[i] < heights[shortestIdx]) {
        shortestIdx = i;
      }
    }
    columns[shortestIdx].push(item);
    heights[shortestIdx] += 1 / item.aspectRatio + 0.16;
  }

  return columns;
}

interface MasonryWallProps {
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
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement) => void;
}

export function MasonryWall({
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
}: MasonryWallProps) {
  const colCount = useResponsiveColumns();

  const columns = useMemo(
    () => distributeToShortestColumns(specimens, colCount),
    [specimens, colCount]
  );
  const t = MESSAGES[locale];

  const gapClass =
    colCount === 5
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
      className={`grid items-start ${gapClass}`}
      style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
    >
      {columns.map((colItems, colIdx) => (
        <div key={colIdx} className="flex flex-col gap-7">
          {colItems.map((specimen) => {
            const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
            const liked = isLiked(specimen.id);
            const saved = isSaved(specimen.id);
            const isPlaying = activeVideoId === specimen.id;
            const isHiddenDuringFlip = hiddenCardId === specimen.id;

            const handleOpen = (e: React.MouseEvent<HTMLAnchorElement>) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                return;
              }
              e.preventDefault();
              const article = e.currentTarget.closest("article");
              const mediaBox = article?.querySelector<HTMLElement>("[data-specimen-media]");
              const rect = (mediaBox ?? e.currentTarget).getBoundingClientRect();
              onOpenSpecimen(specimen, rect, e.currentTarget);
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
                className="group block"
              >
                {/* Pure Media Link — zero overlays on artwork */}
                <a
                  href={`/s/${specimen.slug}`}
                  onClick={handleOpen}
                  aria-label={title}
                  className="block rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-cobalt)]"
                >
                  <div
                    data-specimen-media
                    className="relative w-full overflow-hidden rounded-[10px] border border-[var(--hairline-card)] bg-[var(--bg-surface)] transition-colors duration-150 group-hover:border-[var(--hairline-hover)]"
                    style={{
                      aspectRatio: `${specimen.aspectRatio}`,
                      opacity: isHiddenDuringFlip ? 0 : 1,
                    }}
                  >
                    <SpecimenPreview specimen={specimen} playing={isPlaying} />
                  </div>
                </a>

                {/* Single-Line Caption: Full-width title, feathered Heart + Bookmark overlay on hover */}
                <div className="relative mt-2.5 flex items-center">
                  <a
                    href={`/s/${specimen.slug}`}
                    onClick={handleOpen}
                    className={`block min-w-0 flex-1 truncate rounded-[4px] text-[14px] leading-[1.45] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-85 ${
                      liked || saved ? "pr-14" : "pr-0"
                    }`}
                  >
                    {title}
                  </a>

                  <div
                    className={`absolute right-0 flex items-center gap-1 bg-gradient-to-l from-[var(--bg-void)] via-[var(--bg-void)]/95 to-transparent pl-5 transition-opacity duration-150 ${
                      liked || saved
                        ? "opacity-100"
                        : "pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleLike(specimen.id)}
                      aria-label={t.likesLabel}
                      title={t.likesLabel}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-[5px] transition-all duration-150 ${
                        liked
                          ? "text-[var(--state-liked)] opacity-100"
                          : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--state-liked)]"
                      }`}
                    >
                      <Heart
                        className="h-[13.5px] w-[13.5px]"
                        strokeWidth={1.6}
                        fill={liked ? "currentColor" : "none"}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleSave(specimen.id)}
                      aria-label={saved ? t.saved : t.save}
                      title={saved ? t.saved : t.save}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-[5px] transition-all duration-150 ${
                        saved
                          ? "text-[var(--accent-cobalt)] opacity-100"
                          : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      <Bookmark
                        className="h-[13.5px] w-[13.5px]"
                        strokeWidth={1.6}
                        fill={saved ? "currentColor" : "none"}
                        aria-hidden="true"
                      />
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

const SKELETON_RATIOS = [1.32, 0.82, 0.98, 1.24, 0.88, 0.85, 0.86, 0.92, 0.84, 1.06, 1.3, 0.85];

export function MasonrySkeleton() {
  const colCount = useResponsiveColumns();
  const items = useMemo(
    () => SKELETON_RATIOS.map((aspectRatio, idx) => ({ id: idx, aspectRatio })),
    []
  );
  const columns = useMemo(
    () => distributeToShortestColumns(items, colCount),
    [items, colCount]
  );

  return (
    <div
      aria-busy="true"
      aria-label="Loading specimens"
      className="grid items-start gap-5"
      style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
    >
      {columns.map((col, cIdx) => (
        <div key={cIdx} className="flex flex-col gap-7">
          {col.map((cell) => (
            <div key={cell.id}>
              <div
                className="skeleton-surface w-full rounded-[10px] border border-[var(--hairline-card)]"
                style={{ aspectRatio: `${cell.aspectRatio}` }}
              />
              <div className="mt-2.5">
                <div className="skeleton-surface h-3.5 w-3/4 rounded" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
