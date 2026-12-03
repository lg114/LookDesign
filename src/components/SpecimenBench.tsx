"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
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

/**
 * Returns `null` during SSR & initial hydration so the first paint uses a pure-CSS
 * responsive grid matching the exact breakpoints (zero mobile/ultrawide column jump),
 * then upgrades to row-first shortest-column JS masonry after mount.
 */
function useResponsiveColumns(): number | null {
  const [cols, setCols] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setCols(getColumnCount(window.innerWidth));
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
}

/** Pure-CSS responsive column classes for SSR first paint, clamped to available specimen count. */
function getSsrGridClasses(count: number): string {
  const cols =
    count <= 1
      ? "grid-cols-1"
      : count === 2
        ? "grid-cols-1 min-[640px]:grid-cols-2"
        : count === 3
          ? "grid-cols-1 min-[640px]:grid-cols-2 min-[960px]:grid-cols-3"
          : count === 4
            ? "grid-cols-1 min-[640px]:grid-cols-2 min-[960px]:grid-cols-3 min-[1280px]:grid-cols-4"
            : "grid-cols-1 min-[640px]:grid-cols-2 min-[960px]:grid-cols-3 min-[1280px]:grid-cols-4 min-[1920px]:grid-cols-5";

  const gaps =
    "gap-x-3 gap-y-7 min-[640px]:gap-x-4 min-[960px]:gap-x-[18px] min-[1280px]:gap-x-5 min-[1920px]:gap-x-6";

  return `${cols} ${gaps}`;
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

interface MasonrySpecimenCardProps {
  specimen: Specimen;
  locale: Locale;
  orderIdx: number;
  isPlaying: boolean;
  isHiddenDuringExpand: boolean;
  liked: boolean;
  saved: boolean;
  onToggleLike: (id: string) => void;
  onToggleSave: (id: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}

/**
 * Isolated bench card owning a stable `articleRef` so `registerCard` only runs on
 * mount/unmount rather than re-subscribing `IntersectionObserver` on every spotlight tick.
 */
const MasonrySpecimenCard = memo(function MasonrySpecimenCard({
  specimen,
  locale,
  orderIdx,
  isPlaying,
  isHiddenDuringExpand,
  liked,
  saved,
  onToggleLike,
  onToggleSave,
  registerCard,
  onCardEnter,
  onCardLeave,
  onOpenSpecimen,
}: MasonrySpecimenCardProps) {
  const t = MESSAGES[locale];
  const articleRef = useRef<HTMLElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const titleLinkRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const node = articleRef.current;
    if (!node) return;
    registerCard(specimen.id, node);
    return () => {
      registerCard(specimen.id, null);
    };
  }, [specimen.id, registerCard]);

  const openWithRect = (invoker: HTMLElement | null) => {
    const target = mediaRef.current ?? invoker;
    if (!target) return;
    onOpenSpecimen(specimen, target.getBoundingClientRect(), invoker);
  };

  const specimenTitle = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;

  return (
    <article
      ref={articleRef}
      onMouseEnter={() => {
        if (specimen.hasVideo) onCardEnter(specimen.id);
      }}
      onMouseLeave={() => {
        if (specimen.hasVideo) onCardLeave(specimen.id);
      }}
      className="bench-vt-card group flex flex-col"
      style={{
        viewTransitionName: isHiddenDuringExpand ? undefined : `bench-card-${specimen.id}`,
      }}
    >
      {/* Preview Canvas — bench runs auto-spotlight preview; clicking opens the interactive Focused Stage */}
      <div
        ref={mediaRef}
        data-specimen-media
        onClick={() => openWithRect(titleLinkRef.current)}
        className="relative w-full cursor-pointer overflow-hidden rounded-[14px] border border-[var(--hairline-card)] bg-[var(--bg-surface)] transition-colors duration-150 group-hover:border-[var(--hairline-hover)]"
        style={{
          aspectRatio: `${specimen.aspectRatio}`,
          opacity: isHiddenDuringExpand ? 0 : 1,
        }}
      >
        <div inert className="pointer-events-none h-full w-full">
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
          ref={titleLinkRef}
          href={`/s/${specimen.slug}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            e.preventDefault();
            openWithRect(e.currentTarget);
          }}
          className="min-w-0 flex-1 truncate rounded-[4px] text-[14.5px] leading-[1.4] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-80"
        >
          <MorphLabel
            zh={specimen.titleZh}
            en={specimen.titleEn}
            lang={locale}
            easeWidth={false}
            delayMs={orderIdx * 25}
          />
        </a>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleLike(specimen.id)}
            aria-label={t.likeSpecimen(specimenTitle)}
            aria-pressed={liked}
            title={t.likesLabel}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-[color,opacity,transform] duration-150 ease-out enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9 ${
              liked
                ? "text-[var(--state-liked)] opacity-100"
                : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--state-liked)] [@media(hover:none)]:opacity-100"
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
            aria-label={t.saveSpecimen(specimenTitle)}
            aria-pressed={saved}
            title={saved ? t.saved : t.save}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-[color,opacity,transform] duration-150 ease-out enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9 ${
              saved
                ? "text-[var(--accent-cobalt)] opacity-100"
                : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink-primary)] [@media(hover:none)]:opacity-100"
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
            onClick={(e) => openWithRect(e.currentTarget)}
            aria-label={t.expandSpecimen(specimenTitle)}
            title={t.expandStage}
            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-muted)] opacity-0 transition-[color,opacity,transform] duration-150 ease-out group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink-primary)] enabled:active:scale-[0.96] [@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9"
          >
            <Maximize2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
});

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
 * - Pure-CSS responsive grid on SSR first paint -> row-first shortest-column JS masonry on client.
 * - Live canvases: hovering a video specimen runs its auto-spotlight preview on the bench itself.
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
  const responsiveCols = useResponsiveColumns();
  // Never leave empty columns behind while the archive is still small.
  const colCount =
    responsiveCols === null ? null : Math.max(1, Math.min(responsiveCols, specimens.length));

  const columns = useMemo(
    () => (colCount === null ? null : distributeToShortestColumns(specimens, colCount)),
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

  const renderCard = (specimen: Specimen) => (
    <MasonrySpecimenCard
      key={specimen.id}
      specimen={specimen}
      locale={locale}
      orderIdx={orderIndex.get(specimen.id) ?? 0}
      isPlaying={activeVideoId === specimen.id}
      isHiddenDuringExpand={hiddenCardId === specimen.id}
      liked={isLiked(specimen.id)}
      saved={isSaved(specimen.id)}
      onToggleLike={onToggleLike}
      onToggleSave={onToggleSave}
      registerCard={registerCard}
      onCardEnter={onCardEnter}
      onCardLeave={onCardLeave}
      onOpenSpecimen={onOpenSpecimen}
    />
  );

  // SSR & initial hydration frame: responsive CSS grid matches exact breakpoints with zero jump.
  if (columns === null || colCount === null) {
    return (
      <div className={`grid items-start ${widthClass} ${getSsrGridClasses(specimens.length)}`}>
        {specimens.map(renderCard)}
      </div>
    );
  }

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
          {colItems.map(renderCard)}
        </div>
      ))}
    </div>
  );
}
