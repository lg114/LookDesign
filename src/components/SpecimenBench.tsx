"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Heart, Maximize2 } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";

const SpecimenCard = memo(function SpecimenCard({
  specimen, locale, isPlaying, isHiddenDuringExpand, liked, onToggleLike, registerCard, onCardEnter, onCardLeave, onOpenSpecimen,
}: {
  specimen: Specimen; locale: Locale; isPlaying: boolean; isHiddenDuringExpand: boolean; liked: boolean;
  onToggleLike: (id: string) => void; registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void; onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}) {
  const t = MESSAGES[locale];
  const articleRef = useRef<HTMLElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const titleLinkRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const node = articleRef.current;
    if (!node) return;
    registerCard(specimen.id, node);
    return () => registerCard(specimen.id, null);
  }, [specimen.id, registerCard]);

  const open = (invoker: HTMLElement | null) => {
    const target = mediaRef.current ?? invoker;
    if (target) onOpenSpecimen(specimen, target.getBoundingClientRect(), invoker);
  };
  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const subtitle = locale === "zh-CN" ? specimen.subtitleZh : specimen.subtitleEn;
  const hoverBtn = "inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-[color,opacity,transform] duration-150 ease-out enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9";

  return (
    <article
      ref={articleRef}
      onMouseEnter={specimen.hasVideo ? () => onCardEnter(specimen.id) : undefined}
      onMouseLeave={specimen.hasVideo ? () => onCardLeave(specimen.id) : undefined}
      className="bench-vt-card group flex flex-col"
      style={{ viewTransitionName: isHiddenDuringExpand ? undefined : `bench-card-${specimen.id}` }}
    >
      <div
        ref={mediaRef}
        data-specimen-media
        onClick={() => open(titleLinkRef.current)}
        className="specimen-media-frame relative w-full cursor-pointer overflow-hidden rounded-[12px] bg-[#141414] transition-[transform,filter] duration-180 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-[2px] [@media(hover:hover)]:group-hover:brightness-[1.08] motion-reduce:transform-none"
        style={{
          aspectRatio: String(specimen.aspectRatio),
          opacity: isHiddenDuringExpand ? 0 : 1,
        }}
      >
        <div inert className="pointer-events-none h-full w-full">
          <SpecimenPreview specimen={specimen} locale={locale} playing={isPlaying} interactive={false} />
        </div>
      </div>

      <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
        <div className="min-w-0 flex-1">
          <a
            ref={titleLinkRef}
            href={`/s/${specimen.slug}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              open(e.currentTarget);
            }}
            className="block truncate rounded-[4px] text-[14px] leading-[1.35] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-80"
          >
            {title}
          </a>
          {subtitle ? (
            <p className="mt-0.5 truncate text-[12.5px] leading-[1.4] font-normal text-[var(--ink-muted)]">
              {subtitle}
            </p>
          ) : null}
        </div>

        <div className="-mt-0.5 flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => onToggleLike(specimen.id)}
            aria-label={t.likeSpecimen(title)}
            aria-pressed={liked}
            title={t.likesLabel}
            className={`${hoverBtn} ${liked ? "text-[var(--state-liked)] opacity-100" : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--state-liked)] [@media(hover:none)]:opacity-100"}`}
          >
            <Heart className="h-[14px] w-[14px]" strokeWidth={1.65} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={(e) => open(e.currentTarget)}
            aria-label={t.expandSpecimen(title)}
            title={t.expandStage}
            className={`${hoverBtn} text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink-primary)] [@media(hover:none)]:opacity-100`}
          >
            <Maximize2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
});

function getMasonryColCount(width: number, itemCount: number) {
  if (width < 620) return 1;
  if (width < 980) return 2;
  if (width >= 1460 && itemCount >= 4) return 4;
  return 3;
}

/**
 * Distributes specimens row-first into whichever column is visually shortest,
 * preserving left-to-right top-row order while packing uneven aspect ratios cleanly.
 */
function distributeMasonryColumns(specimens: Specimen[], colCount: number): Specimen[][] {
  const safeCols = Math.max(1, colCount);
  const buckets: Specimen[][] = Array.from({ length: safeCols }, () => []);
  const heights = new Array<number>(safeCols).fill(0);

  for (const specimen of specimens) {
    let target = 0;
    for (let i = 1; i < safeCols; i++) {
      if (heights[i] < heights[target]) target = i;
    }
    buckets[target].push(specimen);
    heights[target] += 1 / Math.max(0.4, specimen.aspectRatio) + 0.28;
  }

  return buckets;
}

export function SpecimenBench({
  specimens, locale, activeVideoId, hiddenCardId, isLiked, ...callbacks
}: {
  specimens: Specimen[]; locale: Locale; activeVideoId: string | null; hiddenCardId: string | null; isLiked: (id: string) => boolean;
  onToggleLike: (id: string) => void; registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void; onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}) {
  const benchRef = useRef<HTMLDivElement | null>(null);
  const [colCount, setColCount] = useState(3);

  useEffect(() => {
    const el = benchRef.current;
    if (!el) return;

    const syncCols = (width: number) => {
      if (width <= 0) return;
      const next = getMasonryColCount(width, specimens.length);
      setColCount((prev) => (prev === next ? prev : next));
    };

    syncCols(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) syncCols(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [specimens.length]);

  const columns = useMemo(
    () => distributeMasonryColumns(specimens, colCount),
    [specimens, colCount]
  );

  return (
    <div ref={benchRef} className="specimen-bench-container w-full">
      <div
        className="specimen-masonry w-full"
        style={{ "--masonry-cols": colCount } as React.CSSProperties}
      >
        {columns.map((colSpecimens, colIndex) => (
          <div key={colIndex} className="specimen-masonry-col">
            {colSpecimens.map((s) => (
              <SpecimenCard
                key={s.id}
                specimen={s}
                locale={locale}
                isPlaying={activeVideoId === s.id}
                isHiddenDuringExpand={hiddenCardId === s.id}
                liked={isLiked(s.id)}
                {...callbacks}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
