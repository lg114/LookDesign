"use client";

import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Check, Code2, Terminal } from "lucide-react";
import { getCachedSpecimenDocs, loadSpecimenDocs, type Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { CardLikeButton } from "@/components/CardLikeButton";

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy command
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.readOnly = true;
    ta.style.cssText = "position:fixed;inset:0;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

const SpecimenCard = memo(function SpecimenCard({
  specimen,
  locale,
  isPlaying,
  shouldMount,
  liked,
  onToggleLike,
  onCopiedNotice,
  registerCard,
  registerLazyCard,
  onCardEnter,
  onCardLeave,
}: {
  specimen: Specimen;
  locale: Locale;
  isPlaying: boolean;
  shouldMount: boolean;
  liked: boolean;
  onToggleLike: (id: string) => void;
  onCopiedNotice: (msg: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  registerLazyCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
}) {
  const t = MESSAGES[locale];
  const articleRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "code" | null>(null);
  const [loadingWhich, setLoadingWhich] = useState<"prompt" | "code" | null>(null);

  useEffect(() => {
    const node = articleRef.current;
    if (!node) return;
    registerCard(specimen.id, node);
    registerLazyCard(specimen.id, node);
    return () => {
      registerCard(specimen.id, null);
      registerLazyCard(specimen.id, null);
    };
  }, [specimen.id, registerCard, registerLazyCard]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleQuickCopy = useCallback(
    async (which: "prompt" | "code", e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (loadingWhich) return;

      const cached = getCachedSpecimenDocs(specimen.visualId);
      let text = which === "prompt" ? cached?.prompt : cached?.code;

      if (!text && specimen.hasDocs) {
        setLoadingWhich(which);
        try {
          const docs = await loadSpecimenDocs(specimen);
          text = which === "prompt" ? docs?.prompt : docs?.code;
        } finally {
          if (mountedRef.current) setLoadingWhich(null);
        }
      }

      if (!text || !mountedRef.current) return;
      const copied = await copyTextToClipboard(text);
      if (!copied || !mountedRef.current) return;

      setCopiedWhich(which);
      onCopiedNotice(which === "prompt" ? t.copiedPrompt : t.copiedCode);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedWhich(null), 1800);
    },
    [loadingWhich, specimen, onCopiedNotice, t.copiedPrompt, t.copiedCode]
  );

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;

  return (
    <article
      ref={articleRef}
      data-specimen-slug={specimen.slug}
      data-mounted={shouldMount ? "true" : "false"}
      onMouseEnter={specimen.hasVideo ? () => onCardEnter(specimen.id) : undefined}
      onMouseLeave={specimen.hasVideo ? () => onCardLeave(specimen.id) : undefined}
      className="bench-vt-card specimen-bento-item specimen-box group isolate flex flex-col overflow-hidden rounded-card bg-card transition-colors duration-200 ease-out [@media(hover:hover)]:hover:bg-card-hover motion-reduce:transition-none"
      style={{ viewTransitionName: `bench-card-${specimen.id}` }}
    >
      <div
        data-specimen-media
        className="specimen-media-frame relative isolate w-full overflow-hidden rounded-t-card"
      >
        <div className="specimen-stage h-full w-full">
          {shouldMount ? (
            <SpecimenPreview specimen={specimen} locale={locale} playing={isPlaying} interactive />
          ) : (
            <div aria-hidden="true" className="h-full w-full" />
          )}
        </div>
      </div>

      <div className="flex flex-col px-3 pt-2 pb-2.5">
        <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
          <h2 className="min-w-0 flex-1 truncate text-[0.90625rem] leading-[1.3] font-medium tracking-[-0.015em] text-ink">
            {title}
          </h2>
          <CardLikeButton
            liked={liked}
            ariaLabel={t.likeSpecimen(title)}
            onToggle={() => onToggleLike(specimen.id)}
          />
        </div>

        {specimen.hasDocs ? (
          <div className="grid grid-cols-2 gap-1.5">
            {(["prompt", "code"] as const).map((which) => {
              const isCopied = copiedWhich === which;
              const isLoading = loadingWhich === which;
              const label =
                which === "prompt"
                  ? isCopied ? t.copiedPrompt : t.copyPrompt
                  : isCopied ? t.copiedCode : t.copyCode;

              return (
                <button
                  key={which}
                  type="button"
                  data-testid={`card-copy-${which}-${specimen.slug}`}
                  disabled={isLoading}
                  onClick={(e) => void handleQuickCopy(which, e)}
                  className={`group/btn inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-control px-2.5 text-[0.75rem] font-medium transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.98] [@media(pointer:coarse)]:min-h-11 ${
                    isCopied
                      ? "bg-copied-surface text-copied"
                      : "bg-control text-ink-body [@media(hover:hover)]:bg-transparent [@media(hover:hover)]:text-[#8C8C8C] [@media(hover:hover)]:group-hover:bg-white/[0.05] [@media(hover:hover)]:group-hover:text-ink-body group-focus-within:bg-white/[0.05] group-focus-within:text-ink-body [@media(hover:hover)]:hover:!bg-control-hover [@media(hover:hover)]:hover:!text-ink"
                  }`}
                >
                  {isCopied ? (
                    <Check className="h-3 w-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  ) : which === "prompt" ? (
                    <Terminal
                      className="h-3 w-3 shrink-0 text-ink-muted transition-colors duration-150 [@media(hover:hover)]:text-[#6E6E6E] [@media(hover:hover)]:group-hover:text-ink-secondary group-focus-within:text-ink-secondary [@media(hover:hover)]:group-hover/btn:!text-ink"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  ) : (
                    <Code2
                      className="h-3 w-3 shrink-0 text-ink-muted transition-colors duration-150 [@media(hover:hover)]:text-[#6E6E6E] [@media(hover:hover)]:group-hover:text-ink-secondary group-focus-within:text-ink-secondary [@media(hover:hover)]:group-hover/btn:!text-ink"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </article>
  );
});

export function SpecimenBench({
  specimens,
  locale,
  activeVideoId,
  scrollContainerRef,
  isLiked,
  ...callbacks
}: {
  specimens: Specimen[];
  locale: Locale;
  activeVideoId: string | null;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  isLiked: (id: string) => boolean;
  onToggleLike: (id: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
}) {
  const [liveCopyMsg, setLiveCopyMsg] = useState("");
  const [mountedIds, setMountedIds] = useState<ReadonlySet<string>>(() => new Set());

  const mountedIdsRef = useRef(mountedIds);
  mountedIdsRef.current = mountedIds;
  const lazyNodesRef = useRef(new Map<string, HTMLElement>());
  const lazyIoRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    const root = scrollContainerRef?.current ?? null;
    const io = new IntersectionObserver(
      (entries) => {
        const entered: string[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = (entry.target as HTMLElement).dataset.lazyId;
          if (id) entered.push(id);
          io.unobserve(entry.target);
        }
        if (entered.length === 0) return;

        setMountedIds((prev) => {
          let dirty = false;
          for (const id of entered) {
            if (!prev.has(id)) {
              dirty = true;
              break;
            }
          }
          if (!dirty) return prev;
          const next = new Set(prev);
          for (const id of entered) next.add(id);
          return next;
        });
      },
      { root, rootMargin: "180px 0px", threshold: 0.01 }
    );

    lazyIoRef.current = io;
    lazyNodesRef.current.forEach((node, id) => {
      if (!mountedIdsRef.current.has(id)) {
        io.observe(node);
      }
    });

    return () => {
      io.disconnect();
      lazyIoRef.current = null;
    };
  }, [scrollContainerRef]);

  const registerLazyCard = useCallback((id: string, node: HTMLElement | null) => {
    const prev = lazyNodesRef.current.get(id);
    if (prev && prev !== node) {
      lazyIoRef.current?.unobserve(prev);
    }
    if (node) {
      node.dataset.lazyId = id;
      lazyNodesRef.current.set(id, node);
      if (!mountedIdsRef.current.has(id)) {
        lazyIoRef.current?.observe(node);
      }
    } else {
      lazyNodesRef.current.delete(id);
    }
  }, []);

  const countMode = specimens.length <= 1 ? "1" : specimens.length === 2 ? "2" : "many";

  const handleCopiedNotice = useCallback((msg: string) => {
    setLiveCopyMsg("");
    requestAnimationFrame(() => setLiveCopyMsg(msg));
  }, []);

  return (
    <div className="specimen-bench-container w-full">
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveCopyMsg}
      </span>
      <div className="specimen-bento w-full" data-count={countMode}>
        {specimens.map((s) => (
          <SpecimenCard
            key={s.id}
            specimen={s}
            locale={locale}
            isPlaying={activeVideoId === s.id}
            shouldMount={mountedIds.has(s.id)}
            liked={isLiked(s.id)}
            onCopiedNotice={handleCopiedNotice}
            registerLazyCard={registerLazyCard}
            {...callbacks}
          />
        ))}
      </div>
    </div>
  );
}
