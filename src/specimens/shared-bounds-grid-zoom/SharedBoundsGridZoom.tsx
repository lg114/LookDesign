"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Aperture, Compass, Layers, Waves, X } from "lucide-react";

export interface GridZoomItem {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  tags?: readonly string[];
  icon?: React.ReactNode;
}

export interface SharedBoundsGridZoomProps {
  items?: readonly GridZoomItem[];
  expandedIndex?: number | null;
  onExpandedChange?: (index: number | null) => void;
  disabled?: boolean;
  className?: string;
}

interface CardSpring {
  expand: number;
  expandVel: number;
  expandTarget: number;
  dim: number;
  dimVel: number;
  dimTarget: number;
}

interface CardDom {
  card: HTMLDivElement | null;
  openBtn: HTMLButtonElement | null;
  closeBtn: HTMLButtonElement | null;
  icon: HTMLSpanElement | null;
  header: HTMLDivElement | null;
  detail: HTMLDivElement | null;
}

const iconProps = { className: "h-[13.5px] w-[13.5px]", strokeWidth: 1.85, "aria-hidden": true as const };

const DEFAULT_ITEMS: readonly GridZoomItem[] = [
  { id: "optics", title: "Optics", subtitle: "Focal depth", body: "Balance contrast and scale so primary surfaces step forward cleanly without hard outlines.", tags: ["Surface", "Tonal"], icon: <Aperture {...iconProps} /> },
  { id: "rhythm", title: "Rhythm", subtitle: "Spatial pace", body: "Keep margins and anchors consistent so overview and detail read as one continuous space.", tags: ["Grid", "Continuity"], icon: <Compass {...iconProps} /> },
  { id: "inertia", title: "Inertia", subtitle: "Spring decay", body: "Carry momentum across interruptions so opening or closing responds immediately mid-flight.", tags: ["Motion", "Damped"], icon: <Waves {...iconProps} /> },
  { id: "hierarchy", title: "Hierarchy", subtitle: "Quiet focus", body: "Recede surrounding peers gently in scale and luminance while the chosen card claims space.", tags: ["Depth", "Shared"], icon: <Layers {...iconProps} /> },
];

const STAGE_W = 256;
const STAGE_H = 196;
const GRID_GAP = 8;
const CELL_W = (STAGE_W - GRID_GAP) / 2;
const CELL_H = (STAGE_H - GRID_GAP) / 2;
const ZOOM_K = 320;
const ZOOM_DAMP = 2 * Math.sqrt(ZOOM_K) * 0.84;
const PEER_K = 280;
const PEER_DAMP = 2 * Math.sqrt(PEER_K) * 0.86;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - v) * k - vel * c) * dt;
  return [v + nextVel * dt, nextVel];
}

export function SharedBoundsGridZoom({
  items = DEFAULT_ITEMS,
  expandedIndex: controlledExpanded,
  onExpandedChange,
  disabled = false,
  className = "",
}: SharedBoundsGridZoomProps) {
  const safeItems = (items.length >= 4 ? items : DEFAULT_ITEMS).slice(0, 4);
  const [internalExpanded, setInternalExpanded] = useState<number | null>(null);
  const expandedIndex = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const [topCardIndex, setTopCardIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMessage, setLiveMessage] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardDomRef = useRef<CardDom[]>([]);
  const reducedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const springsRef = useRef<CardSpring[]>(
    safeItems.map((_, idx) => ({
      expand: expandedIndex === idx ? 1 : 0,
      expandVel: 0,
      expandTarget: expandedIndex === idx ? 1 : 0,
      dim: expandedIndex !== null && expandedIndex !== idx ? 1 : 0,
      dimVel: 0,
      dimTarget: expandedIndex !== null && expandedIndex !== idx ? 1 : 0,
    }))
  );

  const getCardDom = (idx: number): CardDom =>
    (cardDomRef.current[idx] ??= { card: null, openBtn: null, closeBtn: null, icon: null, header: null, detail: null });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0) return;
      const hRatio = rect.height > 0 ? rect.height / STAGE_H : 1;
      const next = Math.round(clamp(Math.min(1, rect.width / STAGE_W, hRatio), 0.65, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintAll = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < safeItems.length; i++) {
      const s = springs[i];
      const d = cardDomRef.current[i];
      if (!s || !d) continue;

      const ex = clamp(s.expand, 0, 1.02);
      const exC = clamp(s.expand, 0, 1);
      const dm = clamp(s.dim, 0, 1);

      if (d.card) {
        d.card.style.transform = `translate(${lerp((i % 2) * (CELL_W + GRID_GAP), 0, exC).toFixed(2)}px, ${lerp(Math.floor(i / 2) * (CELL_H + GRID_GAP), 0, exC).toFixed(2)}px) scale(${(1 - 0.1 * dm).toFixed(4)})`;
        d.card.style.width = `${lerp(CELL_W, STAGE_W, exC).toFixed(2)}px`;
        d.card.style.height = `${lerp(CELL_H, STAGE_H, exC).toFixed(2)}px`;
        d.card.style.borderRadius = `${lerp(14, 16, exC).toFixed(2)}px`;
        d.card.style.opacity = (1 - dm).toFixed(3);
      }
      if (d.icon) {
        const size = lerp(26, 30, exC);
        const pos = lerp(12, 16, exC).toFixed(2);
        d.icon.style.transform = `translate(${pos}px, ${pos}px)`;
        d.icon.style.width = `${size.toFixed(2)}px`;
        d.icon.style.height = `${size.toFixed(2)}px`;
        d.icon.style.borderRadius = `${(size * 0.3).toFixed(2)}px`;
      }
      if (d.header) {
        d.header.style.transform = `translate(${lerp(12, 16, exC).toFixed(2)}px, ${lerp(52, 56, exC).toFixed(2)}px)`;
      }
      if (d.detail) {
        const vis = clamp((ex - 0.38) / 0.62, 0, 1);
        d.detail.style.opacity = vis.toFixed(3);
        d.detail.style.transform = `translate(0, ${((1 - vis) * 8).toFixed(2)}px)`;
      }
      if (d.closeBtn) {
        const vis = clamp((ex - 0.42) / 0.58, 0, 1);
        d.closeBtn.style.opacity = vis.toFixed(3);
        d.closeBtn.style.transform = `scale(${(0.84 + 0.16 * vis).toFixed(3)})`;
      }
    }
  }, [safeItems.length]);

  const snapAllToTargets = useCallback(() => {
    for (const s of springsRef.current) {
      s.expand = s.expandTarget; s.expandVel = 0;
      s.dim = s.dimTarget; s.dimVel = 0;
    }
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapAllToTargets();
  }, [reducedMotion, snapAllToTargets]);

  useEffect(() => {
    if (disabled) { setHoveredIndex(null); setLiveMessage(""); }
  }, [disabled]);

  useEffect(() => {
    if (expandedIndex !== null) setTopCardIndex(expandedIndex);
  }, [expandedIndex]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      if (reducedRef.current) { snapAllToTargets(); lastTs = 0; return; }

      let allSettled = true;
      for (const s of springsRef.current) {
        [s.expand, s.expandVel] = stepSpring(s.expand, s.expandVel, s.expandTarget, ZOOM_K, ZOOM_DAMP, dt);
        if (Math.abs(s.expandTarget - s.expand) < 0.0015 && Math.abs(s.expandVel) < 0.01) {
          s.expand = s.expandTarget; s.expandVel = 0;
        } else allSettled = false;

        [s.dim, s.dimVel] = stepSpring(s.dim, s.dimVel, s.dimTarget, PEER_K, PEER_DAMP, dt);
        if (Math.abs(s.dimTarget - s.dim) < 0.002 && Math.abs(s.dimVel) < 0.01) {
          s.dim = s.dimTarget; s.dimVel = 0;
        } else allSettled = false;
      }

      paintAll();
      if (!allSettled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { wakeRef.current = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [paintAll, snapAllToTargets]);

  useEffect(() => {
    springsRef.current.forEach((s, i) => {
      s.expandTarget = expandedIndex === i ? 1 : 0;
      s.dimTarget = expandedIndex !== null && expandedIndex !== i ? 1 : 0;
    });
    if (reducedMotion) snapAllToTargets();
    else wakeRef.current();
  }, [expandedIndex, reducedMotion, snapAllToTargets]);

  const setExpanded = (next: number | null) => {
    if (controlledExpanded === undefined) setInternalExpanded(next);
    onExpandedChange?.(next);
  };

  const openCard = (idx: number, { focusClose = false, announce = true } = {}) => {
    if (disabled) return;
    setTopCardIndex(idx);
    setExpanded(idx);
    setHoveredIndex(null);
    if (announce) setLiveMessage(`Opened ${safeItems[idx].title}`);
    if (focusClose) requestAnimationFrame(() => cardDomRef.current[idx]?.closeBtn?.focus());
  };

  const closeCard = (restoreIdx: number, { restoreFocus = false, announce = true } = {}) => {
    if (disabled) return;
    setExpanded(null);
    if (announce) setLiveMessage("Closed detail");
    if (restoreFocus) requestAnimationFrame(() => cardDomRef.current[restoreIdx]?.openBtn?.focus());
  };

  return (
    <div ref={containerRef} className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}>
      <div className="relative shrink-0" style={{ width: `${(STAGE_W * stageScale).toFixed(2)}px`, height: `${(STAGE_H * stageScale).toFixed(2)}px` }}>
        <div
          data-testid="shared-bounds-grid-zoom"
          data-expanded-index={expandedIndex === null ? "none" : String(expandedIndex)}
          onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredIndex(null); }}
          onKeyDown={(e) => {
            if (!disabled && expandedIndex !== null && e.key === "Escape") {
              e.preventDefault();
              closeCard(expandedIndex, { restoreFocus: true, announce: true });
            }
          }}
          className="relative h-[196px] w-[256px]"
          style={stageScale < 1 ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" } : undefined}
        >
          {safeItems.map((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const isExpanded = expandedIndex === idx;
            const isPeerHidden = expandedIndex !== null && !isExpanded;
            const isHovered = !disabled && hoveredIndex === idx && expandedIndex === null;

            const cardBg = isExpanded ? "bg-[#EFEFEF] dark:bg-[#262626]" : isHovered ? "bg-[#ECECEC] dark:bg-[#232323]" : "bg-[#F4F4F4] dark:bg-[#1C1C1C]";
            const iconTone = isExpanded
              ? "bg-[#E0E0E0] text-[#141414] dark:bg-[#343434] dark:text-[#FAFAFA]"
              : isHovered
                ? "bg-[#E2E2E2] text-[#262626] dark:bg-[#2E2E2E] dark:text-[#E2E2E2]"
                : "bg-[#E7E7E7] text-[#5C5C5C] dark:bg-[#252525] dark:text-[#A0A0A0]";

            return (
              <div
                key={item.id}
                ref={(el) => { getCardDom(idx).card = el; }}
                data-testid={`zoom-card-${item.id}`}
                aria-hidden={isPeerHidden || undefined}
                onPointerEnter={(e) => { if (!disabled && expandedIndex === null && e.pointerType !== "touch") setHoveredIndex(idx); }}
                onClick={(e) => { if (!disabled && isExpanded) { e.stopPropagation(); closeCard(idx, { announce: true }); } }}
                className={`absolute top-0 left-0 overflow-hidden transition-[background-color] duration-200 ${cardBg} ${
                  isPeerHidden ? "pointer-events-none" : !disabled && isExpanded ? "cursor-pointer" : ""
                }`}
                style={{ zIndex: isExpanded ? 30 : topCardIndex === idx ? 20 : 10 + idx }}
              >
                <button
                  ref={(el) => { getCardDom(idx).openBtn = el; }}
                  type="button"
                  data-testid={`zoom-open-${item.id}`}
                  aria-expanded={isExpanded}
                  aria-label={`${item.title}, ${item.subtitle}. Expand detail.`}
                  disabled={disabled || expandedIndex !== null}
                  tabIndex={!disabled && expandedIndex === null ? 0 : -1}
                  onClick={(e) => {
                    if (disabled || expandedIndex !== null) return;
                    e.stopPropagation();
                    openCard(idx, { focusClose: e.detail === 0, announce: true });
                  }}
                  onKeyDown={(e) => {
                    if (disabled || expandedIndex !== null) return;
                    const next =
                      e.key === "ArrowRight" || e.key === "ArrowLeft" ? row * 2 + ((col + 1) % 2)
                        : e.key === "ArrowDown" || e.key === "ArrowUp" ? ((row + 1) % 2) * 2 + col
                          : e.key === "Home" ? 0
                            : e.key === "End" ? safeItems.length - 1
                              : null;
                    if (next !== null) { e.preventDefault(); cardDomRef.current[next]?.openBtn?.focus(); }
                  }}
                  className={`absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                    !disabled && expandedIndex === null ? "cursor-pointer" : "pointer-events-none"
                  }`}
                />

                {item.icon ? (
                  <span
                    ref={(el) => { getCardDom(idx).icon = el; }}
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0 left-0 z-20 inline-flex items-center justify-center transition-colors duration-200 ${iconTone}`}
                  >
                    {item.icon}
                  </span>
                ) : null}

                <button
                  ref={(el) => { getCardDom(idx).closeBtn = el; }}
                  type="button"
                  data-testid={`zoom-close-${item.id}`}
                  aria-label={`Close ${item.title} detail`}
                  title="Close"
                  disabled={disabled || !isExpanded}
                  tabIndex={!disabled && isExpanded ? 0 : -1}
                  onClick={(e) => {
                    if (disabled || !isExpanded) return;
                    e.stopPropagation();
                    closeCard(idx, { restoreFocus: e.detail === 0, announce: true });
                  }}
                  className={`absolute top-4 right-4 z-30 inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-[#E0E0E0] text-[#333333] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:bg-[#333333] dark:text-[#E5E5E5] dark:focus-visible:outline-white/50 ${
                    !disabled && isExpanded
                      ? "pointer-events-auto cursor-pointer [@media(hover:hover)]:hover:bg-[#D4D4D4] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#3F3F3F] dark:[@media(hover:hover)]:hover:text-white"
                      : "pointer-events-none"
                  }`}
                >
                  <X className="h-[13px] w-[13px]" strokeWidth={2.1} aria-hidden="true" />
                </button>

                <div ref={(el) => { getCardDom(idx).header = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col whitespace-nowrap">
                  <span className="text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F5F5F5]">{item.title}</span>
                  <span className="mt-[2px] text-[11px] leading-[1.2] font-normal text-[#666666] dark:text-[#8E8E8E]">{item.subtitle}</span>
                </div>

                <div ref={(el) => { getCardDom(idx).detail = el; }} aria-hidden={!isExpanded} className="pointer-events-none absolute bottom-4 left-4 z-20 flex w-[224px] flex-col gap-3 opacity-0">
                  <p className="m-0 text-[11.5px] leading-[1.52] font-normal tracking-[-0.01em] text-[#444444] dark:text-[#C8C8C8]">{item.body}</p>
                  {item.tags?.length ? (
                    <div className="flex items-center gap-1.5">
                      {item.tags.map((tag) => (
                        <span key={tag} className="inline-flex h-[20px] items-center rounded-[6px] bg-[#E2E2E2] px-2 text-[10.5px] leading-none font-medium text-[#4A4A4A] dark:bg-[#323232] dark:text-[#BDBDBD]">
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveMessage}</span>
    </div>
  );
}
