"use client";

import React, { memo, useEffect, useRef } from "react";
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
  const hoverBtn = "inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-[color,opacity,transform] duration-150 ease-out enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

  return (
    <article
      ref={articleRef}
      onMouseEnter={specimen.hasVideo ? () => onCardEnter(specimen.id) : undefined}
      onMouseLeave={specimen.hasVideo ? () => onCardLeave(specimen.id) : undefined}
      className="bench-vt-card specimen-bento-item group flex flex-col"
      style={{ viewTransitionName: isHiddenDuringExpand ? undefined : `bench-card-${specimen.id}` }}
    >
      <div
        ref={mediaRef}
        data-specimen-media
        onClick={() => open(titleLinkRef.current)}
        className="specimen-media-frame relative w-full cursor-pointer overflow-hidden rounded-[12px] bg-[#141414] transition-transform duration-180 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-[2px] motion-reduce:transform-none motion-reduce:transition-none"
        style={{
          opacity: isHiddenDuringExpand ? 0 : 1,
          background: specimen.stageBackdrop ?? "#141414",
        }}
      >
        <div inert className="pointer-events-none h-full w-full">
          <SpecimenPreview specimen={specimen} locale={locale} playing={isPlaying} interactive={false} />
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[12px] ring-1 ring-inset ring-white/[0.12] opacity-0 transition-opacity duration-180 ease-out [@media(hover:hover)]:group-hover:opacity-100 motion-reduce:transition-none"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 bottom-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-[var(--ink-primary)] opacity-0 backdrop-blur-sm transition-opacity duration-150 [@media(hover:hover)]:group-hover:opacity-100 motion-reduce:transition-none"
        >
          <Maximize2 className="h-[13px] w-[13px]" strokeWidth={1.75} />
        </span>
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
            className="block truncate rounded-[4px] text-[0.875rem] leading-[1.35] font-medium text-[var(--ink-primary)] transition-opacity hover:opacity-80"
          >
            {title}
          </a>
          {subtitle ? (
            <p className="mt-0.5 truncate text-[0.8125rem] leading-[1.4] font-normal text-[var(--ink-muted)]">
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
            className={`${hoverBtn} ${liked ? "text-[var(--state-liked)] opacity-100" : "text-[var(--ink-muted)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--state-liked)] [@media(hover:none)]:opacity-100"}`}
          >
            <Heart className="h-[14px] w-[14px]" strokeWidth={1.65} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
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
  const countMode = specimens.length <= 1 ? "1" : specimens.length === 2 ? "2" : "many";

  return (
    <div className="specimen-bench-container w-full">
      <div className="specimen-bento w-full" data-count={countMode}>
        {specimens.map((s) => (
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
    </div>
  );
}
