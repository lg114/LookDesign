"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Heart,
  Pause,
  Play,
  Share2,
  X,
} from "lucide-react";
import type { Specimen } from "@/data/specimens";
import type { CollectionFolder } from "@/hooks/useCollections";
import { formatCompactCount, MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

export interface ModalRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface SpecimenModalProps {
  specimen: Specimen | null;
  sourceRect: ModalRect | null;
  getLiveOriginRect: (specimenId: string) => ModalRect | null;
  locale: Locale;
  isLiked: boolean;
  isSaved: boolean;
  currentFolderId: string | null;
  folders: CollectionFolder[];
  onToggleLike: () => void;
  onSaveToFolder: (folderId: string) => void;
  onRemoveSaved: () => void;
  onRequestClose: () => void;
}

type AnimPhase = "idle" | "flipping" | "expanding" | "open" | "closing-fade" | "closing-flip";

function computeTargetRect(vw: number, vh: number, singleColumn: boolean): ModalRect {
  if (singleColumn && vw >= 960) {
    const w = Math.min(920, vw * 0.84);
    const h = Math.min(760, vh * 0.84);
    return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
  }
  if (vw >= 1920) {
    const w = Math.min(1160, vw * 0.84);
    const h = Math.min(800, vh * 0.84);
    return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
  }
  if (vw >= 1280) {
    const w = Math.min(1120, vw * 0.88);
    const h = Math.min(780, vh * 0.84);
    return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
  }
  if (vw >= 960) {
    const w = vw * 0.94;
    const h = vh * 0.86;
    return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
  }
  const w = vw * 0.94;
  const h = vh * 0.88;
  return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
}

/** Pulls edge-hugging cards slightly inward (>= 16px safe margin) so 3D flip never clips */
function clampSafeSourceRect(rect: ModalRect, vw: number, vh: number): ModalRect {
  const pad = 16;
  const width = Math.min(rect.width, vw - pad * 2);
  const height = Math.min(rect.height, vh - pad * 2);
  const left = Math.max(pad, Math.min(rect.left, vw - pad - width));
  const top = Math.max(pad, Math.min(rect.top, vh - pad - height));
  return { left, top, width, height };
}

export function SpecimenModal({
  specimen,
  sourceRect,
  getLiveOriginRect,
  locale,
  isLiked,
  isSaved,
  currentFolderId,
  folders,
  onToggleLike,
  onSaveToFolder,
  onRemoveSaved,
  onRequestClose,
}: SpecimenModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const rightPaneScrollRef = useRef<HTMLElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<AnimPhase>("idle");
  const [boxRect, setBoxRect] = useState<ModalRect | null>(null);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [contentVisible, setContentVisible] = useState(false);
  const [fadeOnlyMode, setFadeOnlyMode] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(1440);

  // Media playback state
  const [mediaTab, setMediaTab] = useState<"video" | "screens">("video");
  const [playing, setPlaying] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<0.5 | 1>(1);
  const [progress, setProgress] = useState(0.5);
  const [scrubbing, setScrubbing] = useState(false);
  const [activeScreenIdx, setActiveScreenIdx] = useState(0);

  // Right pane tabs & copy feedback
  const [docTab, setDocTab] = useState<"skill" | "spec">("skill");
  const [copiedCli, setCopiedCli] = useState(false);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);

  const t = MESSAGES[locale];

  const hasSkill = Boolean(specimen?.skillMd);
  const hasNotes = Boolean(
    (specimen?.designNotesZh && specimen.designNotesZh.length > 0) ||
      (specimen?.tokens && specimen.tokens.length > 0)
  );
  const isSingleColumn = Boolean(specimen && !hasSkill && !hasNotes);
  const hasScreens = Boolean(specimen?.screens && specimen.screens.length > 0);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Track viewport size for responsive target modal sizing
  useEffect(() => {
    const handleResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewportWidth(vw);
      if (phase === "open") {
        setBoxRect(computeTargetRect(vw, vh, isSingleColumn));
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, [phase, isSingleColumn]);

  // Open orchestration: 180deg flip (0-240ms) overlapped with expand (190-460ms)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog) return;

    clearTimers();
    closingRef.current = false;
    setMediaTab("video");
    setActiveScreenIdx(0);
    setDocTab(specimen.skillMd ? "skill" : "spec");
    setPlaying(true);
    setPlaybackRate(1);
    setProgress(specimen.posterProgress);
    setScrubbing(false);
    setCopiedCli(false);
    setCopiedSkill(false);
    setCopiedLink(false);
    setFolderMenuOpen(false);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewportWidth(vw);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = computeTargetRect(vw, vh, !specimen.skillMd && !specimen.designNotesZh?.length);

    if (!dialog.open) {
      dialog.showModal();
    }

    if (prefersReduced || !sourceRect) {
      // Fallback: no origin card (opened from Collections/URL) or reduced motion
      setFadeOnlyMode(true);
      setBoxRect(target);
      setRotateDeg(180);
      setContentVisible(false);
      setPhase("expanding");

      const t1 = window.setTimeout(() => {
        setContentVisible(true);
        setPhase("open");
      }, 40);
      timersRef.current.push(t1);
      return () => clearTimers();
    }

    // Two-phase overlapping Flip -> Expand (~460ms)
    setFadeOnlyMode(false);
    const safeStart = clampSafeSourceRect(sourceRect, vw, vh);
    setBoxRect(safeStart);
    setRotateDeg(0);
    setContentVisible(false);
    setPhase("flipping");

    // Next frame: trigger 180deg Y-axis flip (240ms)
    const raf = requestAnimationFrame(() => {
      setRotateDeg(180);
    });

    // At 190ms (50ms overlap with flip tail): expand to centered floating modal
    const tExpand = window.setTimeout(() => {
      setPhase("expanding");
      setBoxRect(target);
    }, 190);

    // At 340ms (final 120ms): fade in decoupled inner split content
    const tReveal = window.setTimeout(() => {
      setContentVisible(true);
    }, 340);

    // At 460ms: settled open state
    const tOpen = window.setTimeout(() => {
      setPhase("open");
    }, 460);

    timersRef.current.push(tExpand, tReveal, tOpen);

    return () => {
      cancelAnimationFrame(raf);
      clearTimers();
    };
  }, [specimen, sourceRect, clearTimers]);

  // Animated reverse close (~320ms)
  const triggerClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog || closingRef.current) return;
    closingRef.current = true;
    clearTimers();
    setFolderMenuOpen(false);
    setPlaying(false);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const liveOrigin = getLiveOriginRect(specimen.id);
    const canReverseFlip = !prefersReduced && !fadeOnlyMode && Boolean(liveOrigin);

    if (!canReverseFlip || !liveOrigin) {
      setContentVisible(false);
      setPhase("closing-fade");
      const tDone = window.setTimeout(() => {
        if (dialog.open) dialog.close();
        setPhase("idle");
        onRequestClose();
      }, 170);
      timersRef.current.push(tDone);
      return;
    }

    // Step 1: Quickly fade inner content (90ms)
    setContentVisible(false);
    setPhase("closing-fade");

    // Step 2: Shrink back to origin card & reverse flip 180deg -> 0deg (~230ms)
    const tFlipBack = window.setTimeout(() => {
      const safeBack = clampSafeSourceRect(liveOrigin, window.innerWidth, window.innerHeight);
      setPhase("closing-flip");
      setBoxRect(safeBack);
      setRotateDeg(0);
    }, 80);

    const tDone = window.setTimeout(() => {
      if (dialog.open) dialog.close();
      setPhase("idle");
      onRequestClose();
    }, 320);

    timersRef.current.push(tFlipBack, tDone);
  }, [specimen, fadeOnlyMode, getLiveOriginRect, clearTimers, onRequestClose]);

  // Intercept native Esc / cancel so we play our reverse flip cleanly
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      triggerClose();
    };

    // Light-dismiss pointerdown + pointerup outside modal shell (handles both closedby="any"
    // and Safari fallback, ensuring drag-to-select ending outside never dismisses)
    let pressedOutside = false;
    const isOutsideShell = (e: PointerEvent) => {
      const shell = shellRef.current;
      if (!shell) return false;
      const r = shell.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutsideShell(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutsideShell(e)) {
        triggerClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [triggerClose]);

  const copyText = useCallback(async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    onDone();
  }, []);

  const isDesktopSplit = viewportWidth >= 960 && !isSingleColumn;
  const isTablet = viewportWidth >= 640 && viewportWidth < 960;
  const isMobile = viewportWidth < 640;

  const gridColsStyle = useMemo(() => {
    if (!isDesktopSplit) return undefined;
    return viewportWidth >= 1280
      ? "minmax(0, 1fr) clamp(380px, 38%, 440px)"
      : "minmax(0, 1fr) 360px";
  }, [isDesktopSplit, viewportWidth]);

  if (!specimen) {
    return (
      <dialog
        ref={dialogRef}
        className="look-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
      />
    );
  }

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const notes = locale === "zh-CN" ? specimen.designNotesZh : specimen.designNotesEn;
  const displayLikes = specimen.likes + (isLiked ? 1 : 0);
  const currentScreen = specimen.screens?.[activeScreenIdx];
  const controlledPreviewProgress =
    mediaTab === "screens" && currentScreen
      ? currentScreen.progress
      : scrubbing || !playing
        ? progress
        : null;

  const shellTransition =
    phase === "flipping"
      ? "none"
      : phase === "expanding"
        ? "left 270ms cubic-bezier(0.22,1,0.36,1), top 270ms cubic-bezier(0.22,1,0.36,1), width 270ms cubic-bezier(0.22,1,0.36,1), height 270ms cubic-bezier(0.22,1,0.36,1), opacity 180ms ease, transform 180ms ease"
        : phase === "closing-flip"
          ? "left 230ms cubic-bezier(0.32,0,0.2,1), top 230ms cubic-bezier(0.32,0,0.2,1), width 230ms cubic-bezier(0.32,0,0.2,1), height 230ms cubic-bezier(0.32,0,0.2,1)"
          : "opacity 160ms ease, transform 160ms ease";

  const flipTransition =
    phase === "flipping" || phase === "expanding"
      ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"
      : phase === "closing-flip"
        ? "transform 220ms cubic-bezier(0.32, 0, 0.2, 1)"
        : "none";

  const headingId = `specimen-modal-title-${specimen.id}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      className="look-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {boxRect ? (
        <div
          ref={shellRef}
          className="flip-stage fixed z-50"
          style={{
            left: `${boxRect.left}px`,
            top: `${boxRect.top}px`,
            width: `${boxRect.width}px`,
            height: `${boxRect.height}px`,
            transition: shellTransition,
            opacity:
              fadeOnlyMode && (phase === "closing-fade" || (!contentVisible && phase !== "open"))
                ? 0
                : 1,
            transform:
              fadeOnlyMode && (phase === "closing-fade" || (!contentVisible && phase !== "open"))
                ? "scale(0.96)"
                : "scale(1)",
          }}
        >
          <div
            className="flip-card-inner relative h-full w-full"
            style={{
              transform: `rotateY(${rotateDeg}deg)`,
              transition: flipTransition,
            }}
          >
            {/* Front Face: pure specimen snapshot shown during 0deg -> 90deg */}
            <div className="flip-face absolute inset-0 overflow-hidden rounded-[10px] border border-[var(--hairline-hover)] bg-[var(--bg-surface)]">
              <SpecimenPreview
                specimen={specimen}
                playing={false}
                controlledProgress={specimen.posterProgress}
              />
            </div>

            {/* Back Face: Darkroom Floating Archival Modal (shown 90deg -> 180deg) */}
            <div className="flip-face flip-face-back absolute inset-0 flex flex-col overflow-hidden rounded-[12px] border border-[var(--hairline-modal)] bg-[var(--bg-surface)] text-[var(--ink-primary)]">
              {/* Quiet backface skeleton visible during 90deg -> 180deg flip before expand settles */}
              {!contentVisible ? (
                <div className="flex h-full w-full flex-col justify-between p-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="font-mono text-xs text-[var(--ink-secondary)]">
                      {specimen.id}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-[var(--accent-cobalt)]" />
                  </div>
                  <div className="font-mono text-[11px] tracking-wide text-[var(--ink-secondary)]">
                    LOOKDESIGN ARCHIVE
                  </div>
                </div>
              ) : null}

              {/* Decoupled Modal Content — fades in once shell nears target size */}
              <div
                className="absolute inset-0 flex flex-col overflow-hidden transition-opacity duration-150"
                style={{
                  opacity: contentVisible ? 1 : 0,
                  pointerEvents: contentVisible ? "auto" : "none",
                }}
              >
                {/* Modal Top Header (52px desktop / 48px mobile) */}
                <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 md:h-[52px] md:px-5">
                  <div className="flex min-w-0 items-baseline gap-2.5">
                    <h1
                      id={headingId}
                      className="truncate text-[18px] leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] md:text-[22px]"
                    >
                      {title}
                    </h1>
                    <span className="hidden shrink-0 font-mono text-[12px] text-[var(--ink-secondary)] sm:inline">
                      {specimen.id}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {/* Desktop/Tablet action cluster (Mobile moves Like/Save/Share to sticky footer) */}
                    {!isMobile ? (
                      <>
                        <button
                          type="button"
                          onClick={onToggleLike}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[13px] tabular-nums transition-colors ${
                            isLiked
                              ? "border-white/25 bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                              : "border-white/10 bg-transparent text-[var(--ink-secondary)] hover:border-white/20 hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          <Heart
                            className="h-3.5 w-3.5"
                            strokeWidth={1.5}
                            fill={isLiked ? "currentColor" : "none"}
                            aria-hidden="true"
                          />
                          <span>{formatCompactCount(displayLikes, locale)}</span>
                        </button>

                        {/* Save + Folder selector */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setFolderMenuOpen((v) => !v)}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-2.5 text-[13px] transition-colors ${
                              isSaved
                                ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)]/15 text-[var(--ink-primary)]"
                                : "border-white/10 bg-transparent text-[var(--ink-secondary)] hover:border-white/20 hover:text-[var(--ink-primary)]"
                            }`}
                          >
                            <Bookmark
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                              fill={isSaved ? "currentColor" : "none"}
                              aria-hidden="true"
                            />
                            <span>{isSaved ? t.saved : t.save}</span>
                            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          </button>

                          {folderMenuOpen ? (
                            <div className="absolute right-0 z-30 mt-1.5 w-44 rounded-[6px] border border-[var(--hairline-modal)] bg-[var(--bg-elevated)] p-1">
                              <div className="px-2 py-1 text-[11px] text-[var(--ink-secondary)]">
                                {t.assignFolder}
                              </div>
                              {folders.map((folder) => {
                                const active = currentFolderId === folder.id;
                                return (
                                  <button
                                    key={folder.id}
                                    type="button"
                                    onClick={() => {
                                      onSaveToFolder(folder.id);
                                      setFolderMenuOpen(false);
                                    }}
                                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[13px] text-[var(--ink-primary)] hover:bg-white/10"
                                  >
                                    <span className="truncate">{folder.name}</span>
                                    {active ? (
                                      <Check
                                        className="h-3.5 w-3.5 text-[var(--accent-cobalt)]"
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                      />
                                    ) : null}
                                  </button>
                                );
                              })}
                              {isSaved ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRemoveSaved();
                                    setFolderMenuOpen(false);
                                  }}
                                  className="mt-1 flex w-full items-center rounded border-t border-white/10 px-2 py-1.5 text-left text-[12px] text-[var(--ink-secondary)] hover:bg-white/5 hover:text-[var(--ink-primary)]"
                                >
                                  {t.remove}
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/s/${specimen.slug}`;
                            copyText(url, () => {
                              setCopiedLink(true);
                              window.setTimeout(() => setCopiedLink(false), 1800);
                            });
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-white/10 px-2.5 text-[13px] text-[var(--ink-secondary)] transition-colors hover:border-white/20 hover:text-[var(--ink-primary)]"
                        >
                          {copiedLink ? (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--state-copied)]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          ) : (
                            <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          )}
                          <span className={copiedLink ? "text-[var(--state-copied)]" : ""}>
                            {copiedLink ? t.copiedLink : t.share}
                          </span>
                        </button>
                      </>
                    ) : null}

                    <button
                      type="button"
                      onClick={triggerClose}
                      aria-label={t.close}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-white/10 text-[var(--ink-secondary)] transition-colors hover:border-white/25 hover:text-[var(--ink-primary)]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </header>

                {/* Modal Body: Desktop Split OR Tablet/Mobile Stacked OR Single-Column Pure Media */}
                <div
                  className={
                    isDesktopSplit
                      ? "grid min-h-0 flex-1 overflow-hidden"
                      : "flex min-h-0 flex-1 flex-col overflow-hidden"
                  }
                  style={gridColsStyle ? { gridTemplateColumns: gridColsStyle } : undefined}
                >
                  {/* LEFT / TOP MEDIA STAGE */}
                  <div
                    className={`flex flex-col overflow-hidden bg-[#090A0C] p-4 ${
                      isDesktopSplit
                        ? "h-full border-r border-white/10"
                        : isSingleColumn
                          ? "min-h-0 flex-1"
                          : "shrink-0 border-b border-white/10"
                    }`}
                    style={
                      !isDesktopSplit && !isSingleColumn
                        ? {
                            height: isTablet
                              ? "clamp(240px, 42vh, 400px)"
                              : "clamp(200px, 36vh, 300px)",
                          }
                        : undefined
                    }
                  >
                    {/* Conditional [Demo Video | Screens] toggle only when multiple screens exist */}
                    {hasScreens ? (
                      <div className="mb-3 flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMediaTab("video");
                            setPlaying(true);
                          }}
                          className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                            mediaTab === "video"
                              ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {t.demoVideo}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMediaTab("screens");
                            setPlaying(false);
                          }}
                          className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                            mediaTab === "screens"
                              ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {t.multiScreens} ({specimen.screens?.length})
                        </button>
                      </div>
                    ) : null}

                    {/* Media Frame locked inside available stage height (object-fit: contain behavior) */}
                    <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
                      <div
                        className="relative max-h-full max-w-full overflow-hidden rounded-[8px] border border-[var(--hairline-card)] bg-black"
                        style={{
                          aspectRatio: `${specimen.aspectRatio}`,
                          height: specimen.aspectRatio < 1 ? "100%" : "auto",
                          width: specimen.aspectRatio >= 1 ? "100%" : "auto",
                        }}
                      >
                        <SpecimenPreview
                          specimen={specimen}
                          playing={mediaTab === "video" && playing && !scrubbing}
                          playbackRate={playbackRate}
                          controlledProgress={controlledPreviewProgress}
                          onProgressChange={setProgress}
                          large
                        />
                      </div>
                    </div>

                    {/* Playback Controls OR Screen Filmstrip */}
                    {mediaTab === "video" ? (
                      <div className="mt-3 flex shrink-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPlaying((v) => !v)}
                          aria-label={playing ? t.pause : t.play}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:border-white/30"
                        >
                          {playing ? (
                            <Pause className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                        </button>

                        <input
                          type="range"
                          min={0}
                          max={1000}
                          value={Math.round(progress * 1000)}
                          aria-label="Timeline"
                          onPointerDown={() => setScrubbing(true)}
                          onPointerUp={() => setScrubbing(false)}
                          onChange={(e) => {
                            const next = Number(e.target.value) / 1000;
                            setProgress(next);
                          }}
                          className="h-1 flex-1 cursor-pointer accent-[var(--accent-cobalt)]"
                        />

                        <div className="flex shrink-0 items-center rounded-[6px] border border-white/10 bg-[var(--bg-elevated)] p-0.5 font-mono text-[11px]">
                          {([0.5, 1] as const).map((rate) => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => setPlaybackRate(rate)}
                              className={`rounded-[4px] px-1.5 py-0.5 transition-colors ${
                                playbackRate === rate
                                  ? "bg-white/15 text-[var(--ink-primary)]"
                                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {rate}×
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : specimen.screens ? (
                      <div className="mt-3 flex shrink-0 items-center gap-2 overflow-x-auto pb-0.5">
                        {specimen.screens.map((scr, idx) => (
                          <button
                            key={scr.id}
                            type="button"
                            onClick={() => setActiveScreenIdx(idx)}
                            className={`shrink-0 rounded-[6px] border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                              activeScreenIdx === idx
                                ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)]/15 text-[var(--ink-primary)]"
                                : "border-white/10 bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:border-white/25"
                            }`}
                          >
                            {locale === "zh-CN" ? scr.labelZh : scr.labelEn}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {/* RIGHT / BOTTOM SKILL & DESIGN BREAKDOWN PANE (independent vertical scroll + floating overlay bar) */}
                  {!isSingleColumn ? (
                    <div className="relative min-h-0 flex-1 overflow-hidden bg-[var(--bg-surface)]">
                      <aside
                        ref={rightPaneScrollRef}
                        className="overlay-scroll-native h-full overflow-y-auto overscroll-contain bg-[var(--bg-surface)]"
                      >
                      {/* Sticky Top CLI & Copy Delivery Header (only when specimen has Agent Skill) */}
                      {hasSkill && specimen.cli && specimen.skillMd ? (
                        <div className="sticky top-0 z-10 border-b border-white/10 bg-[var(--bg-surface)]/95 p-4 backdrop-blur-xs">
                          <div className="rounded-[6px] border border-white/10 bg-[var(--bg-elevated)] px-3 py-2 font-mono text-[12px] leading-[1.5] break-all whitespace-pre-wrap text-[var(--ink-primary)]">
                            <span className="mr-1.5 select-none text-[var(--ink-secondary)]">$</span>
                            {specimen.cli}
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                copyText(specimen.cli!, () => {
                                  setCopiedCli(true);
                                  window.setTimeout(() => setCopiedCli(false), 1800);
                                })
                              }
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-3 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-white/30"
                            >
                              {copiedCli ? (
                                <Check
                                  className="h-3.5 w-3.5 text-[var(--state-copied)]"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              ) : (
                                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              )}
                              <span className={copiedCli ? "text-[var(--state-copied)]" : ""}>
                                {copiedCli ? t.copiedCli : t.copyCli}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                copyText(specimen.skillMd!, () => {
                                  setCopiedSkill(true);
                                  window.setTimeout(() => setCopiedSkill(false), 1800);
                                })
                              }
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt-fill)] px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
                            >
                              {copiedSkill ? (
                                <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              )}
                              <span>{copiedSkill ? t.copiedSkill : t.copySkill}</span>
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {/* Scrollable Details Body */}
                      <div className="space-y-5 p-4 pb-8">
                        {/* Tab Switcher when both Skill & Design Notes exist */}
                        {hasSkill && hasNotes ? (
                          <div className="flex items-center gap-4 border-b border-white/10 pb-2 text-[13px]">
                            <button
                              type="button"
                              onClick={() => setDocTab("skill")}
                              className={`relative pb-1 font-medium transition-colors ${
                                docTab === "skill"
                                  ? "text-[var(--ink-primary)]"
                                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {t.skillSource}
                              {docTab === "skill" ? (
                                <span className="absolute right-0 -bottom-[9px] left-0 h-[2px] bg-[var(--accent-cobalt)]" />
                              ) : null}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDocTab("spec")}
                              className={`relative pb-1 font-medium transition-colors ${
                                docTab === "spec"
                                  ? "text-[var(--ink-primary)]"
                                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {t.specBreakdown}
                              {docTab === "spec" ? (
                                <span className="absolute right-0 -bottom-[9px] left-0 h-[2px] bg-[var(--accent-cobalt)]" />
                              ) : null}
                            </button>
                          </div>
                        ) : !hasSkill ? (
                          <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">
                            {t.designBreakdown}
                          </h2>
                        ) : null}

                        {/* Core Design Tokens */}
                        {specimen.tokens && specimen.tokens.length > 0 ? (
                          <section>
                            <h3 className="text-[12px] font-medium text-[var(--ink-secondary)]">
                              {t.tokenPreview}
                            </h3>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              {specimen.tokens.map((swatch) => (
                                <button
                                  key={swatch.name}
                                  type="button"
                                  onClick={() =>
                                    copyText(swatch.hex, () => {
                                      setCopiedToken(swatch.hex);
                                      window.setTimeout(() => setCopiedToken(null), 1400);
                                    })
                                  }
                                  className="flex items-center gap-2 rounded-[6px] border border-white/10 bg-[var(--bg-elevated)] px-2.5 py-1.5 text-left transition-colors hover:border-white/25"
                                >
                                  <span
                                    className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-white/20"
                                    style={{ background: swatch.hex }}
                                  />
                                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--ink-primary)]">
                                    {copiedToken === swatch.hex ? "Copied" : swatch.hex}
                                  </span>
                                </button>
                              ))}
                            </div>
                            {specimen.typographyMeta || specimen.layoutMeta ? (
                              <div className="mt-2.5 space-y-1 font-mono text-[12px] text-[var(--ink-secondary)]">
                                {specimen.typographyMeta ? <div>{specimen.typographyMeta}</div> : null}
                                {specimen.layoutMeta ? <div>{specimen.layoutMeta}</div> : null}
                              </div>
                            ) : null}
                          </section>
                        ) : null}

                        {/* SKILL.md Reader OR Design Notes */}
                        {hasSkill && docTab === "skill" ? (
                          <section>
                            <h3 className="text-[12px] font-medium text-[var(--ink-secondary)]">
                              {t.skillPreviewTitle}
                            </h3>
                            <pre className="dark-scroller mt-2 overflow-x-auto rounded-[6px] border border-white/10 bg-[var(--bg-elevated)] p-3 font-mono text-[12px] leading-[1.6] whitespace-pre-wrap text-[var(--ink-primary)]">
                              {specimen.skillMd}
                            </pre>
                          </section>
                        ) : notes && notes.length > 0 ? (
                          <section>
                            <h3 className="text-[12px] font-medium text-[var(--ink-secondary)]">
                              {t.designNotesTitle}
                            </h3>
                            <ul className="mt-2 space-y-2.5 text-[14px] leading-[1.65] text-[var(--ink-primary)]">
                              {notes.map((line, i) => (
                                <li key={i} className="flex gap-2">
                                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--accent-cobalt)]" />
                                  <span>{line}</span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        ) : null}
                      </div>
                    </aside>
                    <OverlayScrollbar scrollRef={rightPaneScrollRef} insetY={8} />
                  </div>
                  ) : null}
                </div>

                {/* Mobile Sticky Bottom Action Bar (< 640px) */}
                {isMobile ? (
                  <footer className="flex h-12 shrink-0 items-center justify-between border-t border-white/10 bg-[var(--bg-surface)] px-4">
                    <button
                      type="button"
                      onClick={onToggleLike}
                      className="inline-flex items-center gap-1.5 text-[13px] text-[var(--ink-primary)] tabular-nums"
                    >
                      <Heart
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        fill={isLiked ? "currentColor" : "none"}
                        aria-hidden="true"
                      />
                      <span>{formatCompactCount(displayLikes, locale)}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          isSaved ? onRemoveSaved() : onSaveToFolder(folders[0]?.id ?? "default")
                        }
                        className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] border px-3 text-[13px] ${
                          isSaved
                            ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)]/15 text-[var(--ink-primary)]"
                            : "border-white/15 text-[var(--ink-secondary)]"
                        }`}
                      >
                        <Bookmark
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                          fill={isSaved ? "currentColor" : "none"}
                          aria-hidden="true"
                        />
                        <span>{isSaved ? t.saved : t.save}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}/s/${specimen.slug}`;
                          copyText(url, () => {
                            setCopiedLink(true);
                            window.setTimeout(() => setCopiedLink(false), 1800);
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-white/15 px-3 text-[13px] text-[var(--ink-secondary)]"
                      >
                        <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        <span>{copiedLink ? t.copiedLink : t.share}</span>
                      </button>
                    </div>
                  </footer>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
