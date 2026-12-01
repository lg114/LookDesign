"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Eye, Heart } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { formatCompactCount, MESSAGES, type Locale } from "@/lib/i18n";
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
    // Relative vertical footprint: inverse aspect ratio + ~0.24 for 2-line caption & vertical gap
    heights[shortestIdx] += 1 / item.aspectRatio + 0.24;
  }

  return columns;
}

interface MasonryWallProps {
  specimens: Specimen[];
  locale: Locale;
  activeVideoId: string | null;
  hiddenCardId: string | null;
  isLiked: (id: string) => boolean;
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
            const displayLikes = specimen.likes + (liked ? 1 : 0);
            const isPlaying = activeVideoId === specimen.id;
            const isHiddenDuringFlip = hiddenCardId === specimen.id;

            return (
              <a
                key={specimen.id}
                href={`/s/${specimen.slug}`}
                ref={(node) => registerCard(specimen.id, node)}
                onMouseEnter={() => {
                  if (specimen.hasVideo) onCardEnter(specimen.id);
                }}
                onMouseLeave={() => {
                  if (specimen.hasVideo) onCardLeave(specimen.id);
                }}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                    return;
                  }
                  e.preventDefault();
                  const mediaBox = e.currentTarget.querySelector<HTMLElement>(
                    "[data-specimen-media]"
                  );
                  const rect = (mediaBox ?? e.currentTarget).getBoundingClientRect();
                  onOpenSpecimen(specimen, rect, e.currentTarget);
                }}
                className="group block rounded-[10px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-cobalt)]"
              >
                {/* Pure Media Container — zero badges/buttons over artwork */}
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

                {/* Minimal 2-Line Caption directly on #000000 void canvas */}
                <div className="mt-2.5">
                  <h2 className="line-clamp-2 text-[14px] leading-[1.45] font-medium text-[var(--ink-primary)]">
                    {title}
                  </h2>
                  <div className="mt-1 flex items-center gap-3 text-[12px] leading-[1.2] text-[var(--ink-muted)] tabular-nums">
                    <span
                      className="inline-flex items-center gap-1"
                      title={`${specimen.views.toLocaleString(locale)} ${t.viewsLabel}`}
                    >
                      <Eye
                        className="h-[13px] w-[13px] shrink-0"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>{formatCompactCount(specimen.views, locale)}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        liked ? "text-[var(--ink-primary)]" : ""
                      }`}
                      title={`${displayLikes.toLocaleString(locale)} ${t.likesLabel}`}
                    >
                      <Heart
                        className="h-[13px] w-[13px] shrink-0"
                        strokeWidth={1.5}
                        fill={liked ? "currentColor" : "none"}
                        aria-hidden="true"
                      />
                      <span>{formatCompactCount(displayLikes, locale)}</span>
                    </span>
                  </div>
                </div>
              </a>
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
              <div className="mt-2.5 space-y-2">
                <div className="skeleton-surface h-3.5 w-3/4 rounded" />
                <div className="flex gap-3">
                  <div className="skeleton-surface h-3 w-12 rounded" />
                  <div className="skeleton-surface h-3 w-10 rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
