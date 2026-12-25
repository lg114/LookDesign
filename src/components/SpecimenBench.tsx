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
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { CardLikeButton } from "@/components/CardLikeButton";

export type FilterTransitionMode = "filter" | "search";

export interface SpecimenBenchHandle {
  captureBeforeFilter: (mode?: FilterTransitionMode) => void;
}

const EAGER_MOUNT_COUNT = 16;

const LIGHT_PROMPT_OVERRIDE = [
  "THEME OVERRIDE — LIGHT MODE (active on LookDesign when copied):",
  "- Adapt all dark hex tokens below to LookDesign's strictly neutral Light Mode palette (prefer Tailwind `dark:` pairs so dark mode stays supported when the host project uses it), keeping every geometry, spring constant, timing curve, and interaction detail unchanged:",
  "  - Canvas / Stage: #FFFFFF card on #F5F5F5 page (strictly neutral R = G = B).",
  "  - Ink (WCAG AA >= 4.5:1): primary #141414, body #333333, secondary #575757, muted #666666–#6E6E6E, focus outline black/35.",
  "  - Surfaces & 4-tier Elevation: L0 embedded wells/controls pure flat #F4F4F4 / #EBEBEB / #E2E2E2 (no shadow/ring); L1 inputs & empty slots `ring-1 ring-inset ring-black/[0.08]` (focused `black/[0.16]`, no drop shadow); L2 sliding thumbs/knobs `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)]`; L3 floating popovers/decks/sheets `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]`.",
  "  - Inverted primary fills: #141414 surface with #FFFFFF ink. Light-mode semantic accents: green #16A34A / #166534, red #DC2626 / #B91C1C, rose #F43F6B, blue #2563EB. Avoid hardcoded dark RGB in rAF/JS — drive dynamic color interpolation with CSS custom properties + `color-mix()`.",
].join("\n");

const LIGHT_PROMPT_SPECIAL: Partial<Record<string, string>> = {
  "ambient-weather-card":
    "  - Specimen-specific Light Mode sky: keep white typography and luminous particles over crisp daytime sky backdrops (Clear #2E7AD1, Cloudy #566F8A, Rain #405670, Snow #4E6C8C, Fog #5E6C7A, Storm #2E3852) with sunlit light clouds and frosted controls (`bg-black/20`, active pill `bg-white/[0.24]`).",
  "theme-eclipse-toggle":
    "  - Specimen-specific Light Mode preview: rest in the light state (sun icon on soft #EFEFEF circular button over #FFFFFF stage) and launch a #141414 dark eclipse wave outward on toggle.",
};

function formatPromptForCurrentTheme(prompt: string, slug: string): string {
  if (typeof document === "undefined" || document.documentElement.classList.contains("dark")) {
    return prompt;
  }
  const extra = LIGHT_PROMPT_SPECIAL[slug];
  const header = extra ? `${LIGHT_PROMPT_OVERRIDE}\n${extra}` : LIGHT_PROMPT_OVERRIDE;
  return `${header}\n\n---\n\n${prompt}`;
}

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
  const mountedRef = useRef(true);

  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "code" | null>(null);
  const [loadingWhich, setLoadingWhich] = useState<"prompt" | "code" | null>(null);

  useLayoutEffect(() => {
    const node = articleRef.current;
    if (!node) return;
    registerFlipNode(specimen.id, node);
    return () => {
      registerFlipNode(specimen.id, null);
    };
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
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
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
      if (loadingWhich) return;

      const cached = getCachedSpecimenDocs(specimen.slug);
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
      const payload = which === "prompt" ? formatPromptForCurrentTheme(text, specimen.slug) : text;
      const copied = await copyTextToClipboard(payload);
      if (!copied || !mountedRef.current) return;

      setCopiedWhich(which);
      onCopiedNotice(which === "prompt" ? "Copied Prompt" : "Copied Code");
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedWhich(null), 1800);
    },
    [loadingWhich, specimen, onCopiedNotice]
  );

  const handleToggleLike = useCallback(() => {
    onToggleLike(specimen.id);
  }, [onToggleLike, specimen.id]);

  return (
    <article
      ref={articleRef}
      data-specimen-slug={specimen.slug}
      onMouseEnter={specimen.autoPlay ? () => onCardEnter(specimen.id) : undefined}
      onMouseLeave={specimen.autoPlay ? () => onCardLeave(specimen.id) : undefined}
      className={`specimen-card group flex flex-col overflow-hidden rounded-card bg-card transition-colors duration-200 ease-out [@media(hover:hover)]:hover:bg-card-hover motion-reduce:transition-none ${
        specimen.featured ? "specimen-card-featured" : ""
      }`}
    >
      <div
        data-specimen-media
        className="specimen-media-frame relative w-full overflow-hidden rounded-t-card"
      >
        <div
          className="specimen-stage h-full w-full"
          style={stageVisible ? undefined : { display: "none" }}
        >
          {shouldMount ? (
            <SpecimenPreview specimen={specimen} playing={isPlaying && stageVisible} interactive />
          ) : (
            <div aria-hidden="true" className="h-full w-full" />
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3.5 pt-2 pb-2.5">
        <h2 className="min-w-0 flex-1 truncate pl-0.5 text-[0.875rem] leading-[1.3] font-medium tracking-[-0.015em] text-ink">
          {specimen.title}
        </h2>

        <div className="flex shrink-0 items-center gap-0.5">
          {specimen.hasDocs
            ? (["prompt", "code"] as const).map((which) => {
                const isCopied = copiedWhich === which;
                const isLoading = loadingWhich === which;
                const actionTitle = which === "prompt" ? "Copy Prompt" : "Copy Code";
                const copiedShort = which === "prompt" ? "Prompt" : "Code";
                const expandedW = which === "prompt" ? "w-[74px]" : "w-[64px]";

                return (
                  <button
                    key={which}
                    type="button"
                    data-testid={`card-copy-${which}-${specimen.slug}`}
                    disabled={isLoading}
                    aria-label={isCopied ? `Copied ${copiedShort}` : `${actionTitle} for ${specimen.title}`}
                    onPointerEnter={prefetchDocs}
                    onFocus={prefetchDocs}
                    onClick={(e) => void handleQuickCopy(which, e)}
                    className={`group/btn relative inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-nav transition-[width,background-color,color,transform] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] enabled:active:scale-[0.93] motion-reduce:transition-none [@media(pointer:coarse)]:min-h-10 [@media(pointer:coarse)]:min-w-10 ${
                      isCopied
                        ? `${expandedW} gap-1 bg-copied-surface px-2 text-copied`
                        : "w-7 bg-transparent text-ink-muted [@media(hover:hover)]:group-hover:text-ink-secondary [@media(hover:hover)]:hover:!bg-control [@media(hover:hover)]:hover:!text-ink group-focus-within:text-ink-secondary"
                    }`}
                  >
                    {!isCopied ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-1/2 bottom-full z-20 mb-1.5 translate-x-1/2 translate-y-1 rounded-[7px] bg-[#141414] px-2 py-1 text-[10.5px] leading-none font-medium whitespace-nowrap text-[#FAFAFA] opacity-0 transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [@media(hover:hover)]:group-hover/btn:translate-y-0 [@media(hover:hover)]:group-hover/btn:opacity-100 group-focus-visible/btn:translate-y-0 group-focus-visible/btn:opacity-100 dark:bg-[#262626] dark:text-[#FAFAFA]"
                      >
                        {actionTitle}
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
                      <span className="truncate text-[11px] leading-none font-medium">
                        {copiedShort}
                      </span>
                    ) : null}
                  </button>
                );
              })
            : null}

          <CardLikeButton
            liked={liked}
            ariaLabel={`Like ${specimen.title}`}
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
  isLiked,
  ...callbacks
}: {
  specimens: Specimen[];
  activeAutoPlayId: string | null;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  benchRef?: React.Ref<SpecimenBenchHandle>;
  reducedMotion?: boolean;
  emptyState?: React.ReactNode;
  isLiked: (id: string) => boolean;
  onToggleLike: (id: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
}) {
  const [liveCopyMsg, setLiveCopyMsg] = useState("");
  const [mountedIds, setMountedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [stageVisibleIds, setStageVisibleIds] = useState<ReadonlySet<string>>(() => new Set());
  const [offscreenIds, setOffscreenIds] = useState<ReadonlySet<string>>(() => new Set());

  const lazyNodesRef = useRef(new Map<string, HTMLElement>());
  const flipNodesRef = useRef(new Map<string, HTMLElement>());
  const lazyIoRef = useRef<IntersectionObserver | null>(null);
  const pendingFlipRef = useRef<{
    rects: Map<string, { left: number; top: number }>;
    mode: FilterTransitionMode;
  } | null>(null);
  const activeAnimsRef = useRef<Animation[]>([]);

  const registerFlipNode = useCallback((id: string, node: HTMLElement | null) => {
    if (node) {
      flipNodesRef.current.set(id, node);
    } else {
      flipNodesRef.current.delete(id);
    }
  }, []);

  useImperativeHandle(
    benchRef,
    () => ({
      captureBeforeFilter: (mode: FilterTransitionMode = "filter") => {
        // Clear offscreen flags in the same batched render so top EAGER_MOUNT_COUNT cards
        // in the next view render mounted & visible synchronously on frame 0 (zero blank flash).
        setOffscreenIds((prev) => (prev.size === 0 ? prev : new Set()));

        if (reducedMotion) {
          pendingFlipRef.current = null;
          return;
        }

        const container = scrollContainerRef?.current;
        const viewTop = container ? container.getBoundingClientRect().top : 0;
        const viewBottom = container
          ? container.getBoundingClientRect().bottom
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

  // Viewport-scoped FLIP glide for surviving cards + calm staggered enter for newly revealed cards.
  // Runs synchronously before paint via Web Animations API (144Hz compositor-only, zero opacity blink).
  useLayoutEffect(() => {
    const snapshot = pendingFlipRef.current;
    if (!snapshot) return;
    pendingFlipRef.current = null;

    for (const anim of activeAnimsRef.current) {
      anim.cancel();
    }
    activeAnimsRef.current = [];

    if (reducedMotion || specimens.length === 0) return;

    const container = scrollContainerRef?.current;
    const containerRect = container?.getBoundingClientRect();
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

    const nextAnims: Animation[] = [];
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
          const anim = node.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)`, zIndex: 2 },
              { transform: "translate(0px, 0px)", zIndex: 2 },
            ],
            {
              duration: glideDuration,
              easing: easeExpo,
              fill: "none",
            }
          );
          nextAnims.push(anim);
        }
      } else {
        const delay = Math.min(enterIndex * staggerStep, maxStagger);
        enterIndex += 1;
        const anim = node.animate(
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
          {
            duration: enterDuration,
            delay,
            easing: easeExpo,
            fill: "backwards",
          }
        );
        nextAnims.push(anim);
      }
    }

    activeAnimsRef.current = nextAnims;
  }, [specimens, reducedMotion, scrollContainerRef]);

  useEffect(() => {
    return () => {
      for (const anim of activeAnimsRef.current) {
        anim.cancel();
      }
      activeAnimsRef.current = [];
    };
  }, []);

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

        if (entered.length > 0) {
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
        }

        // Hide far-offscreen `.specimen-stage` subtrees without unmounting React state so
        // scrolling skips painting dozens of idle SVG/rAF specimens (holds locked 144Hz).
        setStageVisibleIds((prev) => {
          let dirty = false;
          for (const id of entered) {
            if (!prev.has(id)) {
              dirty = true;
              break;
            }
          }
          if (!dirty) {
            for (const id of exited) {
              if (prev.has(id)) {
                dirty = true;
                break;
              }
            }
          }
          if (!dirty) return prev;
          const next = new Set(prev);
          for (const id of entered) next.add(id);
          for (const id of exited) next.delete(id);
          return next;
        });

        setOffscreenIds((prev) => {
          let dirty = false;
          for (const id of exited) {
            if (!prev.has(id)) {
              dirty = true;
              break;
            }
          }
          if (!dirty) {
            for (const id of entered) {
              if (prev.has(id)) {
                dirty = true;
                break;
              }
            }
          }
          if (!dirty) return prev;
          const next = new Set(prev);
          for (const id of exited) next.add(id);
          for (const id of entered) next.delete(id);
          return next;
        });
      },
      { root, rootMargin: "550px 0px", threshold: 0 }
    );

    lazyIoRef.current = io;
    lazyNodesRef.current.forEach((node) => {
      io.observe(node);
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
      lazyIoRef.current?.observe(node);
    } else {
      lazyNodesRef.current.delete(id);
      setStageVisibleIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setOffscreenIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  const handleCopiedNotice = useCallback((msg: string) => {
    setLiveCopyMsg("");
    requestAnimationFrame(() => setLiveCopyMsg(msg));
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
                isPlaying={activeAutoPlayId === s.id}
                shouldMount={isEager || mountedIds.has(s.id)}
                stageVisible={stageVisibleIds.has(s.id) || (isEager && !offscreenIds.has(s.id))}
                liked={isLiked(s.id)}
                onCopiedNotice={handleCopiedNotice}
                registerLazyCard={registerLazyCard}
                registerFlipNode={registerFlipNode}
                {...callbacks}
              />
            );
          })}
        </div>
      )}
    </div>
  );
});
