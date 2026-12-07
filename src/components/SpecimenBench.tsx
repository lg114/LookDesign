"use client";

import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Check, Code2, Heart, Maximize2, Terminal } from "lucide-react";
import { getCachedSpecimenDocs, loadSpecimenDocs, type Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";

async function copyTextToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
}

const SpecimenCard = memo(function SpecimenCard({
  specimen,
  locale,
  isPlaying,
  isHiddenDuringExpand,
  liked,
  onToggleLike,
  onCopiedNotice,
  registerCard,
  onCardEnter,
  onCardLeave,
  onOpenSpecimen,
}: {
  specimen: Specimen;
  locale: Locale;
  isPlaying: boolean;
  isHiddenDuringExpand: boolean;
  liked: boolean;
  onToggleLike: (id: string) => void;
  onCopiedNotice: (msg: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}) {
  const t = MESSAGES[locale];
  const articleRef = useRef<HTMLElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const titleLinkRef = useRef<HTMLAnchorElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "code" | null>(null);
  const [loadingWhich, setLoadingWhich] = useState<"prompt" | "code" | null>(null);

  useEffect(() => {
    const node = articleRef.current;
    if (!node) return;
    registerCard(specimen.id, node);
    return () => registerCard(specimen.id, null);
  }, [specimen.id, registerCard]);

  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
  }, []);

  const open = (invoker: HTMLElement | null) => {
    const target = mediaRef.current ?? invoker;
    if (target) onOpenSpecimen(specimen, target.getBoundingClientRect(), invoker);
  };

  const handleQuickCopy = useCallback(
    async (which: "prompt" | "code", e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (loadingWhich) return;

      const cached = getCachedSpecimenDocs(specimen.visualId);
      let text =
        which === "prompt"
          ? (cached?.prompt ?? specimen.prompt)
          : (cached?.code ?? specimen.code ?? cached?.skillMd ?? specimen.skillMd);

      if (!text && specimen.hasDocs) {
        setLoadingWhich(which);
        try {
          const docs = await loadSpecimenDocs(specimen);
          text = which === "prompt" ? docs?.prompt : (docs?.code ?? docs?.skillMd);
        } finally {
          setLoadingWhich(null);
        }
      }

      if (!text) return;
      await copyTextToClipboard(text);
      setCopiedWhich(which);
      onCopiedNotice(which === "prompt" ? t.copiedPrompt : t.copiedCode);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedWhich(null), 1800);
    },
    [loadingWhich, specimen, onCopiedNotice, t.copiedPrompt, t.copiedCode]
  );

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const hasExport = Boolean(specimen.hasDocs || specimen.prompt || specimen.code || specimen.skillMd);

  return (
    <article
      ref={articleRef}
      onMouseEnter={specimen.hasVideo ? () => onCardEnter(specimen.id) : undefined}
      onMouseLeave={specimen.hasVideo ? () => onCardLeave(specimen.id) : undefined}
      className="bench-vt-card specimen-bento-item specimen-box group flex flex-col rounded-[20px] bg-[#141414] p-3 transition-colors duration-200 ease-out [@media(hover:hover)]:hover:bg-[#181818] motion-reduce:transition-none"
      style={{ viewTransitionName: isHiddenDuringExpand ? undefined : `bench-card-${specimen.id}` }}
    >
      {/* Live Interactive Dark Stage (Auto-demo yields immediately to user control) */}
      <div
        ref={mediaRef}
        data-specimen-media
        className="specimen-media-frame relative w-full overflow-hidden rounded-[12px]"
        style={{ opacity: isHiddenDuringExpand ? 0 : 1 }}
      >
        <div className="h-full w-full">
          <SpecimenPreview specimen={specimen} locale={locale} playing={isPlaying} interactive />
        </div>
      </div>

      {/* Integrated Card Footer: Single-Line Title + Expand + Like */}
      <div className="flex items-center justify-between gap-2 px-1 pt-2 pb-2.5">
        <a
          ref={titleLinkRef}
          href={`/s/${specimen.slug}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            open(e.currentTarget);
          }}
          className="min-w-0 flex-1 truncate rounded-[4px] text-[0.90625rem] leading-[1.3] font-medium tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          {title}
        </a>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            data-testid={`card-expand-${specimen.slug}`}
            onClick={(e) => {
              e.stopPropagation();
              open(e.currentTarget);
            }}
            aria-label={t.expandSpecimen(title)}
            title={t.expandStage}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[7px] text-[var(--ink-muted)] transition-[color,background-color,transform] duration-150 ease-out hover:bg-white/[0.06] hover:text-[var(--ink-primary)] enabled:active:scale-[0.95] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
          >
            <Maximize2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.7} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(specimen.id);
            }}
            aria-label={t.likeSpecimen(title)}
            aria-pressed={liked}
            className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[7px] transition-[color,background-color,transform] duration-150 ease-out hover:bg-white/[0.06] enabled:active:scale-[0.95] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 ${
              liked ? "text-[var(--state-liked)]" : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"
            }`}
          >
            <Heart className="h-[14.5px] w-[14.5px]" strokeWidth={1.7} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Zero-Click-In Bottom Export Bar (Copy Prompt | Copy Code) */}
      {hasExport ? (
        <div className="grid grid-cols-2 gap-1.5 px-0.5 pt-0.5">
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
                className={`group/btn inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-[0.78125rem] font-medium transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.98] [@media(pointer:coarse)]:min-h-11 ${
                  isCopied
                    ? "bg-[#22c55e]/[0.16] text-[#4ade80]"
                    : "bg-white/[0.05] text-[var(--ink-body)] hover:bg-white/[0.1] hover:text-[var(--ink-primary)]"
                }`}
              >
                {isCopied ? (
                  <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                ) : which === "prompt" ? (
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-colors duration-150 group-hover/btn:text-[var(--ink-primary)]" strokeWidth={1.85} aria-hidden="true" />
                ) : (
                  <Code2 className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-colors duration-150 group-hover/btn:text-[var(--ink-primary)]" strokeWidth={1.85} aria-hidden="true" />
                )}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </article>
  );
});

export function SpecimenBench({
  specimens,
  locale,
  activeVideoId,
  hiddenCardId,
  isLiked,
  ...callbacks
}: {
  specimens: Specimen[];
  locale: Locale;
  activeVideoId: string | null;
  hiddenCardId: string | null;
  isLiked: (id: string) => boolean;
  onToggleLike: (id: string) => void;
  registerCard: (id: string, node: HTMLElement | null) => void;
  onCardEnter: (id: string) => void;
  onCardLeave: (id: string) => void;
  onOpenSpecimen: (specimen: Specimen, sourceRect: DOMRect, invoker: HTMLElement | null) => void;
}) {
  const [liveCopyMsg, setLiveCopyMsg] = useState("");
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
            isHiddenDuringExpand={hiddenCardId === s.id}
            liked={isLiked(s.id)}
            onCopiedNotice={handleCopiedNotice}
            {...callbacks}
          />
        ))}
      </div>
    </div>
  );
}
