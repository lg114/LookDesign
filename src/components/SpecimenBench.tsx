"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Heart, Maximize2 } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { MorphLabel } from "@/components/MorphLabel";

const COL_GAP: Record<number, string> = { 1: "gap-3", 2: "gap-4", 3: "gap-[18px]", 4: "gap-5", 5: "gap-6" };
const SSR_TIERS = ["grid-cols-1", "min-[640px]:grid-cols-2", "min-[960px]:grid-cols-3", "min-[1280px]:grid-cols-4", "min-[1920px]:grid-cols-5"];

const colCountForWidth = (w: number) => (w >= 1920 ? 5 : w >= 1280 ? 4 : w >= 960 ? 3 : w >= 640 ? 2 : 1);

function distributeColumns<T extends { aspectRatio: number }>(items: T[], cols: number): T[][] {
  const out: T[][] = Array.from({ length: cols }, () => []);
  const h = new Array<number>(cols).fill(0);
  for (const item of items) {
    let minIdx = 0;
    for (let i = 1; i < cols; i++) if (h[i] < h[minIdx]) minIdx = i;
    out[minIdx].push(item);
    h[minIdx] += 1 / item.aspectRatio + 0.16;
  }
  return out;
}

const MasonrySpecimenCard = memo(function MasonrySpecimenCard({
  specimen, locale, orderIdx, isPlaying, isHiddenDuringExpand, liked, onToggleLike, registerCard, onCardEnter, onCardLeave, onOpenSpecimen,
}: {
  specimen: Specimen; locale: Locale; orderIdx: number; isPlaying: boolean; isHiddenDuringExpand: boolean; liked: boolean;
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
        className="relative w-full cursor-pointer overflow-hidden rounded-[14px] border border-[var(--hairline-card)] bg-[var(--bg-surface)] transition-[border-color,transform] duration-180 ease-out group-hover:border-[var(--hairline-hover)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-[2px] motion-reduce:transform-none"
        style={{ aspectRatio: `${specimen.aspectRatio}`, opacity: isHiddenDuringExpand ? 0 : 1 }}
      >
        <div inert className="pointer-events-none h-full w-full">
          <SpecimenPreview specimen={specimen} locale={locale} playing={isPlaying} interactive={false} />
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3 px-0.5">
        <a
          ref={titleLinkRef}
          href={`/s/${specimen.slug}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            open(e.currentTarget);
          }}
          className="min-w-0 flex-1 truncate rounded-[4px] text-[14.5px] leading-[1.4] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-80"
        >
          <MorphLabel zh={specimen.titleZh} en={specimen.titleEn} lang={locale} easeWidth={false} delayMs={orderIdx * 25} />
        </a>

        <div className="flex shrink-0 items-center gap-1">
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

export function SpecimenBench({
  specimens, locale, activeVideoId, hiddenCardId, isLiked, ...callbacks
}: {
  specimens: Specimen[]; locale: Locale; activeVideoId: string | null; hiddenCardId: string | null; isLiked: (id: string) => boolean;
  onToggleLike: (id: string) => void; registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void; onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}) {
  const [cols, setCols] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => setCols(colCountForWidth(window.innerWidth));
    sync();
    window.addEventListener("resize", sync, { passive: true });
    return () => window.removeEventListener("resize", sync);
  }, []);

  const colCount = cols === null ? null : Math.max(1, Math.min(cols, specimens.length));
  const columns = useMemo(() => (colCount === null ? null : distributeColumns(specimens, colCount)), [specimens, colCount]);
  const orderIdx = useMemo(() => new Map(specimens.map((s, i) => [s.id, i])), [specimens]);
  const widthCls = specimens.length === 1 ? "mx-auto w-full max-w-[680px]" : "w-full";

  const renderCard = (s: Specimen) => (
    <MasonrySpecimenCard key={s.id} specimen={s} locale={locale} orderIdx={orderIdx.get(s.id) ?? 0} isPlaying={activeVideoId === s.id} isHiddenDuringExpand={hiddenCardId === s.id} liked={isLiked(s.id)} {...callbacks} />
  );

  if (!columns || colCount === null) {
    return (
      <div className={`grid items-start ${widthCls} ${SSR_TIERS.slice(0, Math.min(specimens.length, 5)).join(" ")} gap-x-3 gap-y-7 min-[640px]:gap-x-4 min-[960px]:gap-x-[18px] min-[1280px]:gap-x-5 min-[1920px]:gap-x-6`}>
        {specimens.map(renderCard)}
      </div>
    );
  }

  return (
    <div className={`grid items-start ${widthCls} ${COL_GAP[colCount] ?? "gap-6"}`} style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}>
      {columns.map((items, i) => <div key={i} className="flex flex-col gap-7">{items.map(renderCard)}</div>)}
    </div>
  );
}
