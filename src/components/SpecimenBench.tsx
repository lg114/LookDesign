"use client";

import React, {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Check, Code2, Terminal } from "lucide-react";
import { getCachedSpecimenDocs, loadSpecimenDocs, type Specimen } from "@/data/specimens";
import { copyTextToClipboard, formatPromptForCurrentTheme } from "@/lib/clipboard";
import { COPY } from "@/lib/copy";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { CardLikeButton } from "@/components/CardLikeButton";

export type FilterTransitionMode = "filter" | "search";

export interface SpecimenBenchHandle {
  captureBeforeFilter: (mode?: FilterTransitionMode) => void;
}

const EAGER_MOUNT_COUNT = 8;

interface VisibilityState {
  mounted: ReadonlySet<string>;
  visible: ReadonlySet<string>;
  observed: ReadonlySet<string>;
}

const INITIAL_VIS: VisibilityState = {
  mounted: new Set(),
  visible: new Set(),
  observed: new Set(),
};

const SpecimenCard = memo(function SpecimenCard({
  specimen,
  isDeferred,
  isPlaying,
  shouldMount,
  stageVisible,
  liked,
  onToggleLike,
  onCopiedNotice,
  registerCard,
  registerLazyCard,
  registerFlipNode,
  onCardEnter,
  onCardLeave,
}: {
  specimen: Specimen;
  isDeferred: boolean;
  isPlaying: boolean;
  shouldMount: boolean;
  stageVisible: boolean;
  liked: boolean;
  onToggleLike: (id: string) => void;
  onCopiedNotice: (msg: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  registerLazyCard: (id: string, node: HTMLElement | null) => void;
  registerFlipNode: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
}) {
  const articleRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const copySeqRef = useRef(0);
  const mountedRef = useRef(true);

  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "code" | null>(null);
  const [loadingWhich, setLoadingWhich] = useState<"prompt" | "code" | null>(null);

  const t = COPY;
  const displayTitle = specimen.title;

  useLayoutEffect(() => {
    const node = articleRef.current;
    if (!node) return;
    registerFlipNode(specimen.id, node);
    return () => registerFlipNode(specimen.id, null);
  }, [specimen.id, registerFlipNode]);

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
      copySeqRef.current += 1;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const prefetchDocs = useCallback(() => {
    if (specimen.hasDocs && !getCachedSpecimenDocs(specimen.slug)) {
      void loadSpecimenDocs(specimen);
    }
  }, [specimen]);

  const handleQuickCopy = useCallback(
    async (which: "prompt" | "code", e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const seq = ++copySeqRef.current;

      const cached = getCachedSpecimenDocs(specimen.slug);
      let text = which === "prompt" ? cached?.prompt : cached?.code;

      if (!text && specimen.hasDocs) {
        setLoadingWhich(which);
        try {
          const docs = await loadSpecimenDocs(specimen);
          text = which === "prompt" ? docs?.prompt : docs?.code;
        } finally {
          if (mountedRef.current && copySeqRef.current === seq) {
            setLoadingWhich(null);
          }
        }
      }

      if (!text || !mountedRef.current || copySeqRef.current !== seq) return;
      const payload = which === "prompt" ? formatPromptForCurrentTheme(text, specimen.slug) : text;
      const copied = await copyTextToClipboard(payload);
      if (!copied || !mountedRef.current || copySeqRef.current !== seq) return;

      setCopiedWhich(which);
      onCopiedNotice(t.copied);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        if (mountedRef.current) setCopiedWhich(null);
      }, 1600);
    },
    [specimen, onCopiedNotice, t.copied]
  );

  const handleToggleLike = useCallback(() => {
    onToggleLike(specimen.id);
  }, [onToggleLike, specimen.id]);

  const handleMouseEnter = useCallback(() => {
    if (specimen.autoPlay) onCardEnter(specimen.id);
  }, [specimen.autoPlay, specimen.id, onCardEnter]);

  const handleMouseLeave = useCallback(() => {
    if (specimen.autoPlay) onCardLeave(specimen.id);
  }, [specimen.autoPlay, specimen.id, onCardLeave]);

  return (
    <article
      ref={articleRef}
      data-specimen-slug={specimen.slug}
      onMouseEnter={specimen.autoPlay ? handleMouseEnter : undefined}
      onMouseLeave={specimen.autoPlay ? handleMouseLeave : undefined}
      className={`specimen-card group flex flex-col overflow-hidden rounded-card bg-card transition-colors duration-200 ease-out [@media(hover:hover)]:hover:bg-card-hover motion-reduce:transition-none ${
        isDeferred ? "specimen-card-deferred" : ""
      } ${specimen.featured ? "specimen-card-featured" : ""}`}
    >
      <div
        data-specimen-media
        className="specimen-media-frame relative w-full overflow-hidden rounded-t-card"
      >
        <div
          className={`specimen-stage h-full w-full ${stageVisible ? "" : "specimen-stage-hidden"}`}
        >
          {shouldMount ? (
            <SpecimenPreview specimen={specimen} playing={isPlaying && stageVisible} interactive />
          ) : (
            <div aria-hidden="true" className="h-full w-full" />
          )}
        </div>
      </div>

      <div className="specimen-card-footer flex items-center justify-between gap-2 px-4 pt-2 pb-3">
        <h2
          title={displayTitle}
          className="min-w-0 flex-1 truncate text-[0.875rem] leading-[1.3] font-medium tracking-[-0.015em] text-ink"
        >
          {displayTitle}
        </h2>

        <div className="-mr-1.5 flex shrink-0 items-center gap-1 [@media(pointer:coarse)]:mr-0 [@media(pointer:coarse)]:gap-2">
          {specimen.hasDocs
            ? (["prompt", "code"] as const).map((which) => {
                const isCopied = copiedWhich === which;
                const isLoading = loadingWhich === which;
                const shortLabel = which === "prompt" ? t.prompt : t.code;
                const ariaAction = which === "prompt" ? t.copyPrompt : t.copyCode;

                return (
                  <button
                    key={which}
                    type="button"
                    data-testid={`card-copy-${which}-${specimen.slug}`}
                    disabled={isLoading}
                    aria-label={isCopied ? t.copied : ariaAction}
                    onPointerEnter={prefetchDocs}
                    onFocus={prefetchDocs}
                    onClick={(e) => void handleQuickCopy(which, e)}
                    className={`group/btn relative inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-nav transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] enabled:active:scale-[0.93] motion-reduce:transition-none [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-2 [@media(pointer:coarse)]:after:content-[''] ${
                      isCopied
                        ? "gap-1 bg-copied-surface px-2 text-copied"
                        : "w-7 bg-transparent text-ink-muted [@media(hover:hover)]:group-hover:text-ink-secondary [@media(hover:hover)]:hover:!bg-control [@media(hover:hover)]:hover:!text-ink group-focus-within:text-ink-secondary"
                    }`}
                  >
                    {!isCopied ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-1/2 bottom-full z-20 mb-1.5 translate-x-1/2 translate-y-1 rounded-[7px] bg-[#141414] px-2 py-1 text-[10.5px] leading-none font-medium whitespace-nowrap text-[#FAFAFA] opacity-0 transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [@media(hover:hover)]:group-hover/btn:translate-y-0 [@media(hover:hover)]:group-hover/btn:opacity-100 group-focus-visible/btn:translate-y-0 group-focus-visible/btn:opacity-100 dark:bg-[#262626] dark:text-[#FAFAFA]"
                      >
                        {shortLabel}
                      </span>
                    ) : null}

                    {isCopied ? (
                      <Check className="h-3 w-3 shrink-0" strokeWidth={2.3} aria-hidden="true" />
                    ) : which === "prompt" ? (
                      <Terminal className="h-[13.5px] w-[13.5px] shrink-0" strokeWidth={1.85} aria-hidden="true" />
                    ) : (
                      <Code2 className="h-[14px] w-[14px] shrink-0" strokeWidth={1.85} aria-hidden="true" />
                    )}

                    {isCopied ? (
                      <span className="text-[11px] leading-none font-medium whitespace-nowrap">
                        {shortLabel}
                      </span>
                    ) : null}
                  </button>
                );
              })
            : null}

          <CardLikeButton
            liked={liked}
            ariaLabel={liked ? t.unlike : t.like}
            onToggle={handleToggleLike}
          />
        </div>
      </div>
    </article>
  );
});

export const SpecimenBench = memo(function SpecimenBench({
  specimens,
  activeAutoPlayId,
  scrollContainerRef,
  benchRef,
  reducedMotion = false,
  emptyState,
  likedSet,
  onToggleLike,
  registerCard,
  onCardEnter,
  onCardLeave,
}: {
  specimens: Specimen[];
  activeAutoPlayId: string | null;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  benchRef?: React.Ref<SpecimenBenchHandle>;
  reducedMotion?: boolean;
  emptyState?: React.ReactNode;
  likedSet: ReadonlySet<string>;
  onToggleLike: (id: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
}) {
  const [liveCopyMsg, setLiveCopyMsg] = useState("");
  const [vis, setVis] = useState<VisibilityState>(INITIAL_VIS);

  const lazyNodesRef = useRef(new Map<string, HTMLElement>());
  const flipNodesRef = useRef(new Map<string, HTMLElement>());
  const lazyIoRef = useRef<IntersectionObserver | null>(null);
  const pendingDeletesRef = useRef(new Set<string>());
  const deleteFlushScheduledRef = useRef(false);
  const liveCopyRafRef = useRef(0);
  const pendingFlipRef = useRef<{
    rects: Map<string, { left: number; top: number }>;
    mode: FilterTransitionMode;
  } | null>(null);
  const activeAnimsRef = useRef<Animation[]>([]);

  const registerFlipNode = useCallback((id: string, node: HTMLElement | null) => {
    if (node) flipNodesRef.current.set(id, node);
    else flipNodesRef.current.delete(id);
  }, []);

  useImperativeHandle(
    benchRef,
    () => ({
      captureBeforeFilter: (mode: FilterTransitionMode = "filter") => {
        // Clear observed flags in the same render so top eager cards in the next view render
        // visibly on frame 0 without waiting for the next IntersectionObserver tick.
        setVis((prev) =>
          prev.observed.size === 0 ? prev : { ...prev, observed: new Set() }
        );

        if (reducedMotion || (typeof document !== "undefined" && document.hidden)) {
          pendingFlipRef.current = null;
          return;
        }

        const containerRect = scrollContainerRef?.current?.getBoundingClientRect();
        const viewTop = containerRect ? containerRect.top : 0;
        const viewBottom = containerRect
          ? containerRect.bottom
          : typeof window !== "undefined"
            ? window.innerHeight
            : 900;

        const rects = new Map<string, { left: number; top: number }>();
        flipNodesRef.current.forEach((node, id) => {
          const r = node.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return;
          if (r.bottom >= viewTop - 160 && r.top <= viewBottom + 160) {
            rects.set(id, { left: r.left, top: r.top });
          }
        });
        pendingFlipRef.current = { rects, mode };
      },
    }),
    [reducedMotion, scrollContainerRef]
  );

  // Viewport-scoped FLIP glide for surviving cards + staggered enter for newly revealed cards.
  useLayoutEffect(() => {
    const snapshot = pendingFlipRef.current;
    if (!snapshot) return;
    pendingFlipRef.current = null;

    for (const anim of activeAnimsRef.current) anim.cancel();
    activeAnimsRef.current = [];

    if (reducedMotion || specimens.length === 0 || document.hidden) return;

    const containerRect = scrollContainerRef?.current?.getBoundingClientRect();
    const viewTop = containerRect ? containerRect.top : 0;
    const viewBottom = containerRect
      ? containerRect.bottom
      : typeof window !== "undefined"
        ? window.innerHeight
        : 900;
    const maxGlideDist = Math.max(viewBottom - viewTop, 600) * 1.15;

    const isSearch = snapshot.mode === "search";
    const glideDuration = isSearch ? 280 : 380;
    const enterDuration = isSearch ? 220 : 320;
    const enterOffsetY = isSearch ? 8 : 12;
    const enterScale = isSearch ? 0.988 : 0.98;
    const staggerStep = isSearch ? 10 : 18;
    const maxStagger = isSearch ? 50 : 108;
    const easeExpo = "cubic-bezier(0.22, 1, 0.36, 1)";

    // Pass 1 (DOM reads only): measure all surviving & newly revealed visible cards
    const glideJobs: Array<{ node: HTMLElement; dx: number; dy: number }> = [];
    const enterJobs: Array<{ node: HTMLElement; delay: number }> = [];
    let enterIndex = 0;

    for (const s of specimens) {
      const node = flipNodesRef.current.get(s.id);
      if (!node || typeof node.animate !== "function") continue;

      const nextRect = node.getBoundingClientRect();
      if (nextRect.bottom < viewTop - 120) continue;
      if (nextRect.top > viewBottom + 120) break;

      const prevRect = snapshot.rects.get(s.id);
      if (prevRect) {
        const dx = prevRect.left - nextRect.left;
        const dy = prevRect.top - nextRect.top;
        const dist = Math.hypot(dx, dy);
        if (dist > 1.5 && dist < maxGlideDist) {
          glideJobs.push({ node, dx, dy });
        }
      } else {
        const delay = Math.min(enterIndex * staggerStep, maxStagger);
        enterIndex += 1;
        enterJobs.push({ node, delay });
      }
    }

    // Pass 2 (DOM writes only): start Web Animations with zero interleaved layout reads
    const nextAnims: Animation[] = [];
    for (const { node, dx, dy } of glideJobs) {
      nextAnims.push(
        node.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, zIndex: 2 },
            { transform: "translate(0px, 0px)", zIndex: 2 },
          ],
          { duration: glideDuration, easing: easeExpo, fill: "none" }
        )
      );
    }
    for (const { node, delay } of enterJobs) {
      nextAnims.push(
        node.animate(
          [
            {
              opacity: 0,
              transform: `translate(0px, ${enterOffsetY}px) scale(${enterScale})`,
            },
            {
              opacity: 1,
              transform: "translate(0px, 0px) scale(1)",
            },
          ],
          { duration: enterDuration, delay, easing: easeExpo, fill: "backwards" }
        )
      );
    }

    activeAnimsRef.current = nextAnims;
  }, [specimens, reducedMotion, scrollContainerRef]);

  useEffect(() => {
    return () => {
      for (const anim of activeAnimsRef.current) anim.cancel();
      activeAnimsRef.current = [];
      if (liveCopyRafRef.current) cancelAnimationFrame(liveCopyRafRef.current);
    };
  }, []);

  // Single IntersectionObserver updating one atomic VisibilityState (zero triple-render churn)
  useEffect(() => {
    const root = scrollContainerRef?.current ?? null;
    const io = new IntersectionObserver(
      (entries) => {
        const entered: string[] = [];
        const exited: string[] = [];
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.lazyId;
          if (!id) continue;
          if (entry.isIntersecting) entered.push(id);
          else exited.push(id);
        }
        if (entered.length === 0 && exited.length === 0) return;

        setVis((prev) => {
          let mountedDirty = false;
          let visDirty = false;
          let obsDirty = false;

          for (const id of entered) {
            if (!prev.mounted.has(id)) mountedDirty = true;
            if (!prev.visible.has(id)) visDirty = true;
            if (!prev.observed.has(id)) obsDirty = true;
          }
          for (const id of exited) {
            if (prev.visible.has(id)) visDirty = true;
            if (!prev.observed.has(id)) obsDirty = true;
          }
          if (!mountedDirty && !visDirty && !obsDirty) return prev;

          const mounted = mountedDirty ? new Set(prev.mounted) : prev.mounted;
          if (mountedDirty) {
            for (const id of entered) (mounted as Set<string>).add(id);
          }

          const visible = visDirty ? new Set(prev.visible) : prev.visible;
          if (visDirty) {
            for (const id of entered) (visible as Set<string>).add(id);
            for (const id of exited) (visible as Set<string>).delete(id);
          }

          const observed = obsDirty ? new Set(prev.observed) : prev.observed;
          if (obsDirty) {
            for (const id of entered) (observed as Set<string>).add(id);
            for (const id of exited) (observed as Set<string>).add(id);
          }

          return { mounted, visible, observed };
        });
      },
      { root, rootMargin: "480px 0px", threshold: 0 }
    );

    lazyIoRef.current = io;
    lazyNodesRef.current.forEach((node) => io.observe(node));

    return () => {
      io.disconnect();
      lazyIoRef.current = null;
    };
  }, [scrollContainerRef]);

  const registerLazyCard = useCallback((id: string, node: HTMLElement | null) => {
    const prev = lazyNodesRef.current.get(id);
    if (prev && prev !== node) lazyIoRef.current?.unobserve(prev);
    if (node) {
      pendingDeletesRef.current.delete(id);
      node.dataset.lazyId = id;
      lazyNodesRef.current.set(id, node);
      lazyIoRef.current?.observe(node);
    } else {
      lazyNodesRef.current.delete(id);
      pendingDeletesRef.current.add(id);
      // Batch mass card unmounts during filter switches into a single Set clone instead of O(N) clones
      if (!deleteFlushScheduledRef.current) {
        deleteFlushScheduledRef.current = true;
        queueMicrotask(() => {
          deleteFlushScheduledRef.current = false;
          const stale = pendingDeletesRef.current;
          if (stale.size === 0) return;
          const ids = Array.from(stale);
          stale.clear();
          setVis((cur) => {
            let dirty = false;
            for (const removedId of ids) {
              if (cur.visible.has(removedId) || cur.observed.has(removedId)) {
                dirty = true;
                break;
              }
            }
            if (!dirty) return cur;
            const visible = new Set(cur.visible);
            const observed = new Set(cur.observed);
            for (const removedId of ids) {
              visible.delete(removedId);
              observed.delete(removedId);
            }
            return { ...cur, visible, observed };
          });
        });
      }
    }
  }, []);

  const handleCopiedNotice = useCallback((msg: string) => {
    if (liveCopyRafRef.current) cancelAnimationFrame(liveCopyRafRef.current);
    setLiveCopyMsg("");
    liveCopyRafRef.current = requestAnimationFrame(() => {
      liveCopyRafRef.current = 0;
      setLiveCopyMsg(msg);
    });
  }, []);

  return (
    <div className="specimen-bench-container w-full">
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveCopyMsg}
      </span>
      {specimens.length === 0 && emptyState ? (
        <div className="bench-empty-enter">{emptyState}</div>
      ) : (
        <div className="specimen-bento w-full">
          {specimens.map((s, idx) => {
            const isEager = idx < EAGER_MOUNT_COUNT;
            return (
              <SpecimenCard
                key={s.id}
                specimen={s}
                isDeferred={!isEager}
                isPlaying={activeAutoPlayId === s.id}
                shouldMount={isEager || vis.mounted.has(s.id)}
                stageVisible={vis.visible.has(s.id) || (isEager && !vis.observed.has(s.id))}
                liked={likedSet.has(s.id)}
                onToggleLike={onToggleLike}
                onCopiedNotice={handleCopiedNotice}
                registerCard={registerCard}
                registerLazyCard={registerLazyCard}
                registerFlipNode={registerFlipNode}
                onCardEnter={onCardEnter}
                onCardLeave={onCardLeave}
              />
            );
          })}
        </div>
      )}
    </div>
  );
});
