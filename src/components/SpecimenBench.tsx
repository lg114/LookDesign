"use client";

import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Check, Code2, Terminal } from "lucide-react";
import { getCachedSpecimenDocs, loadSpecimenDocs, type Specimen } from "@/data/specimens";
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
      const copied = await copyTextToClipboard(text);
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
      className="group flex flex-col overflow-hidden rounded-card bg-card transition-colors duration-200 ease-out [@media(hover:hover)]:hover:bg-card-hover motion-reduce:transition-none"
    >
      <div
        data-specimen-media
        className="specimen-media-frame relative w-full overflow-hidden rounded-t-card"
      >
        <div className="specimen-stage h-full w-full">
          {shouldMount ? (
            <SpecimenPreview specimen={specimen} playing={isPlaying} interactive />
          ) : (
            <div aria-hidden="true" className="h-full w-full" />
          )}
        </div>
      </div>

      <div className="flex flex-col px-3 pt-2 pb-2.5">
        <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
          <h2 className="min-w-0 flex-1 truncate text-[0.90625rem] leading-[1.3] font-medium tracking-[-0.015em] text-ink">
            {specimen.title}
          </h2>
          <CardLikeButton
            liked={liked}
            ariaLabel={`Like ${specimen.title}`}
            onToggle={handleToggleLike}
          />
        </div>

        {specimen.hasDocs ? (
          <div className="grid grid-cols-2 gap-1.5">
            {(["prompt", "code"] as const).map((which) => {
              const isCopied = copiedWhich === which;
              const isLoading = loadingWhich === which;
              const label =
                which === "prompt"
                  ? isCopied ? "Copied Prompt" : "Copy Prompt"
                  : isCopied ? "Copied Code" : "Copy Code";

              return (
                <button
                  key={which}
                  type="button"
                  data-testid={`card-copy-${which}-${specimen.slug}`}
                  disabled={isLoading}
                  onPointerEnter={prefetchDocs}
                  onFocus={prefetchDocs}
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
                      className="h-3 w-3 shrink-0 text-ink-muted transition-colors duration-150 [@media(hover:hover)]:text-[#888888] [@media(hover:hover)]:group-hover:text-ink-secondary group-focus-within:text-ink-secondary [@media(hover:hover)]:group-hover/btn:!text-ink"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  ) : (
                    <Code2
                      className="h-3 w-3 shrink-0 text-ink-muted transition-colors duration-150 [@media(hover:hover)]:text-[#888888] [@media(hover:hover)]:group-hover:text-ink-secondary group-focus-within:text-ink-secondary [@media(hover:hover)]:group-hover/btn:!text-ink"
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
  activeAutoPlayId,
  scrollContainerRef,
  isLiked,
  ...callbacks
}: {
  specimens: Specimen[];
  activeAutoPlayId: string | null;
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
  const lazyNodesRef = useRef(new Map<string, HTMLElement>());
  const lazyIoRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    mountedIdsRef.current = mountedIds;
  }, [mountedIds]);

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
      { root, rootMargin: "650px 0px", threshold: 0.01 }
    );

    lazyIoRef.current = io;
    lazyNodesRef.current.forEach((node, id) => {
      if (!mountedIdsRef.current.has(id)) {
        io.observe(node);
      }
    });

    // Warm remaining below-the-fold chunks softly in idle frames so cold downward scrolling stays stutter-free
    let idleCancelled = false;
    let idleHandle = 0;
    let timerHandle = 0;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const scheduleIdleBatch = () => {
      if (idleCancelled) return;
      const runBatch = () => {
        idleHandle = 0;
        timerHandle = 0;
        if (idleCancelled) return;
        const pending: string[] = [];
        lazyNodesRef.current.forEach((_, id) => {
          if (!mountedIdsRef.current.has(id) && pending.length < 5) {
            pending.push(id);
          }
        });
        if (pending.length === 0) return;

        setMountedIds((prev) => {
          const next = new Set(prev);
          for (const id of pending) {
            next.add(id);
            const node = lazyNodesRef.current.get(id);
            if (node) io.unobserve(node);
          }
          return next;
        });
        scheduleIdleBatch();
      };

      if (typeof w.requestIdleCallback === "function") {
        idleHandle = w.requestIdleCallback(runBatch, { timeout: 600 });
      } else {
        timerHandle = window.setTimeout(runBatch, 140);
      }
    };

    const bootTimer = window.setTimeout(scheduleIdleBatch, 700);

    return () => {
      idleCancelled = true;
      window.clearTimeout(bootTimer);
      if (idleHandle && typeof w.cancelIdleCallback === "function") {
        w.cancelIdleCallback(idleHandle);
      }
      if (timerHandle) window.clearTimeout(timerHandle);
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

  const handleCopiedNotice = useCallback((msg: string) => {
    setLiveCopyMsg("");
    requestAnimationFrame(() => setLiveCopyMsg(msg));
  }, []);

  return (
    <div className="specimen-bench-container w-full">
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveCopyMsg}
      </span>
      <div className="specimen-bento w-full">
        {specimens.map((s) => (
          <SpecimenCard
            key={s.id}
            specimen={s}
            isPlaying={activeAutoPlayId === s.id}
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
