"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Calendar, MessageCircle, Package } from "lucide-react";

export interface DeckCardItem {
  id: string;
  label: string;
  subtitle?: string;
  meta?: string;
  icon?: React.ReactNode;
}

export interface StackedCardDeckHandle {
  setExpanded: (next: boolean) => void;
  cyclePromoteNext: () => void;
  reset: () => void;
}

export interface StackedCardDeckProps {
  items?: readonly DeckCardItem[];
  defaultExpanded?: boolean;
  onSelectFront?: (item: DeckCardItem) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<StackedCardDeckHandle>;
}

interface CardSpring {
  y: number; yVel: number; targetY: number;
  scale: number; scaleVel: number; targetScale: number;
  stiffness: number; damp: number;
}

const DEFAULT_ITEMS: readonly DeckCardItem[] = [
  { id: "design", label: "Team Sync", subtitle: "10:30 · Room 4B", meta: "now", icon: <Calendar className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" /> },
  { id: "motion", label: "Maya Lin", subtitle: "Sent updated wireframes", meta: "4m", icon: <MessageCircle className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" /> },
  { id: "layout", label: "Order #4821", subtitle: "Arriving today by 5 PM", meta: "1h", icon: <Package className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" /> },
];

const STACKED_TONES = [
  "bg-[#E8E8E8] dark:bg-[#2A2A2A]",
  "bg-[#F0F0F0] dark:bg-[#222222]",
  "bg-[#F7F7F7] dark:bg-[#1B1B1B]",
] as const;
const STACKED_Y = [-8, 3, 13] as const;
const STACKED_Y_HOVER = [-11, 4, 18] as const;
const STACKED_SCALE = [1, 0.93, 0.86] as const;
const EXPANDED_Y = [-63, 0, 63] as const;

export function StackedCardDeck({
  items = DEFAULT_ITEMS,
  defaultExpanded = false,
  onSelectFront,
  disabled = false,
  className = "",
  ref,
}: StackedCardDeckProps) {
  const deckItems = useMemo(() => (items.length >= 3 ? items : DEFAULT_ITEMS).slice(0, 3), [items]);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [order, setOrder] = useState<string[]>(() => deckItems.map((c) => c.id));
  const [isStackHovered, setIsStackHovered] = useState(false);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const deckRef = useRef<HTMLDivElement | null>(null);
  const cardEls = useRef<Record<string, HTMLButtonElement | null>>({});
  const rt = useRef({ wake: () => {}, reduced: false });
  const springsRef = useRef<Record<string, CardSpring>>(
    Object.fromEntries(
      deckItems.map((card, rank) => {
        const k = 360 - rank * 32;
        const y = defaultExpanded ? EXPANDED_Y[rank] ?? 0 : STACKED_Y[rank] ?? 13;
        const scale = defaultExpanded ? 1 : STACKED_SCALE[rank] ?? 0.86;
        return [card.id, { y, yVel: 0, targetY: y, scale, scaleVel: 0, targetScale: scale, stiffness: k, damp: 2 * Math.sqrt(k) * 0.76 }];
      })
    )
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (disabled) { setIsStackHovered(false); setHoveredCardId(null); }
  }, [disabled]);

  const applyTransforms = useCallback(() => {
    for (const card of deckItems) {
      const el = cardEls.current[card.id];
      const sp = springsRef.current[card.id];
      if (el && sp) el.style.transform = `translate(0px, ${sp.y.toFixed(2)}px) scale(${sp.scale.toFixed(4)})`;
    }
  }, [deckItems]);

  const snapToTargets = useCallback(() => {
    for (const card of deckItems) {
      const sp = springsRef.current[card.id];
      if (!sp) continue;
      sp.y = sp.targetY; sp.scale = sp.targetScale; sp.yVel = sp.scaleVel = 0;
    }
    applyTransforms();
  }, [deckItems, applyTransforms]);

  const restoreFocusToFront = useCallback((frontId: string | undefined) => {
    if (!frontId || !deckRef.current || !document.activeElement || !deckRef.current.contains(document.activeElement)) return;
    const frontEl = cardEls.current[frontId];
    if (frontEl && document.activeElement !== frontEl) frontEl.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => { applyTransforms(); }, [applyTransforms]);

  useEffect(() => {
    rt.current.reduced = reducedMotion;
    if (reducedMotion) snapToTargets();
  }, [reducedMotion, snapToTargets]);

  useEffect(() => {
    if (!expanded || disabled) return;
    const onDown = (e: PointerEvent) => {
      if (deckRef.current && !deckRef.current.contains(e.target as Node)) {
        setExpanded(false);
        setHoveredCardId(null);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [expanded, disabled]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      let anyMoving = false;

      for (const card of deckItems) {
        const sp = springsRef.current[card.id];
        if (!sp) continue;
        if (rt.current.reduced) {
          sp.y = sp.targetY; sp.scale = sp.targetScale; sp.yVel = sp.scaleVel = 0;
          continue;
        }
        sp.yVel += ((sp.targetY - sp.y) * sp.stiffness - sp.yVel * sp.damp) * dt;
        sp.y += sp.yVel * dt;
        sp.scaleVel += ((sp.targetScale - sp.scale) * sp.stiffness - sp.scaleVel * sp.damp) * dt;
        sp.scale += sp.scaleVel * dt;

        const yDone = Math.abs(sp.targetY - sp.y) < 0.05 && Math.abs(sp.yVel) < 0.2;
        const sDone = Math.abs(sp.targetScale - sp.scale) < 0.0008 && Math.abs(sp.scaleVel) < 0.01;
        if (yDone) { sp.y = sp.targetY; sp.yVel = 0; }
        if (sDone) { sp.scale = sp.targetScale; sp.scaleVel = 0; }
        if (!yDone || !sDone) anyMoving = true;
      }

      applyTransforms();
      if (anyMoving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    rt.current.wake = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    const r = rt.current;
    return () => {
      r.wake = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [deckItems, applyTransforms]);

  useEffect(() => {
    const hoverCollapsed = !expanded && !disabled && isStackHovered;
    order.forEach((id, rank) => {
      const sp = springsRef.current[id];
      if (!sp) return;
      const k = 360 - rank * 32;
      sp.stiffness = k;
      sp.damp = 2 * Math.sqrt(k) * 0.76;
      sp.targetY = expanded ? EXPANDED_Y[rank] ?? 0 : hoverCollapsed ? STACKED_Y_HOVER[rank] ?? 18 : STACKED_Y[rank] ?? 13;
      sp.targetScale = expanded ? 1 : STACKED_SCALE[rank] ?? 0.86;
    });
    if (reducedMotion) snapToTargets();
    else rt.current.wake();
  }, [expanded, order, disabled, isStackHovered, reducedMotion, snapToTargets]);

  useImperativeHandle(
    ref,
    () => ({
      setExpanded: (next) => setExpanded(next),
      cyclePromoteNext: () => {
        setOrder((prev) => [prev[1], prev[2], prev[0]]);
        setExpanded(false);
      },
      reset: () => {
        setExpanded(defaultExpanded);
        setOrder(deckItems.map((c) => c.id));
      },
    }),
    [deckItems, defaultExpanded]
  );

  const handleActivate = (card: DeckCardItem) => {
    if (disabled) return;
    if (!expanded) { setExpanded(true); return; }
    const nextOrder = order[0] === card.id ? order : [card.id, ...order.filter((id) => id !== card.id)];
    setOrder(nextOrder);
    setExpanded(false);
    setHoveredCardId(null);
    restoreFocusToFront(nextOrder[0]);
    onSelectFront?.(card);
  };

  return (
    <div
      ref={deckRef}
      role="region"
      aria-label="Stacked card deck"
      data-testid="stacked-card-deck"
      data-expanded={expanded ? "true" : "false"}
      onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setIsStackHovered(true); }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") { setIsStackHovered(false); setHoveredCardId(null); } }}
      onKeyDown={(e) => {
        if (disabled || !expanded) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setExpanded(false);
          setHoveredCardId(null);
          restoreFocusToFront(order[0]);
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
          e.preventDefault();
          const cur = order.findIndex((id) => cardEls.current[id] === document.activeElement);
          const next =
            e.key === "Home" ? 0
              : e.key === "End" ? order.length - 1
                : e.key === "ArrowDown" ? (cur === -1 ? 0 : (cur + 1) % order.length)
                  : cur === -1 ? order.length - 1 : (cur - 1 + order.length) % order.length;
          const nextId = order[next];
          if (nextId) cardEls.current[nextId]?.focus();
        }
      }}
      className={`relative flex h-[188px] w-[244px] max-w-full items-center justify-center select-none ${className}`}
    >
      {deckItems.map((card) => {
        const rank = order.indexOf(card.id);
        const isFront = rank === 0;
        const bgClass = expanded
          ? !disabled && hoveredCardId === card.id
            ? "bg-[#E5E5E5] dark:bg-[#2B2B2B]"
            : "bg-[#EFEFEF] dark:bg-[#242424]"
          : STACKED_TONES[rank] ?? "bg-[#F7F7F7] dark:bg-[#1B1B1B]";

        return (
          <button
            key={card.id}
            ref={(el) => { cardEls.current[card.id] = el; }}
            type="button"
            data-testid={`deck-card-${card.id}`}
            data-rank={rank}
            disabled={disabled}
            tabIndex={disabled ? -1 : expanded || isFront ? 0 : -1}
            aria-expanded={isFront ? expanded : undefined}
            aria-label={expanded ? `Select ${card.label} and collapse deck` : `Expand stacked card deck (${card.label})`}
            onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHoveredCardId(card.id); }}
            onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredCardId((c) => (c === card.id ? null : c)); }}
            onClick={(e) => { e.stopPropagation(); handleActivate(card); }}
            className={`absolute flex h-[54px] w-full items-center rounded-[14px] px-3 text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${bgClass} ${
              disabled ? "pointer-events-none" : "cursor-pointer"
            }`}
            style={{ zIndex: 30 - rank * 10 }}
          >
            <div
              className="flex w-full items-center gap-[10px] transition-opacity duration-180 motion-reduce:transition-none"
              style={{ opacity: expanded || isFront ? 1 : 0 }}
            >
              {card.icon && (
                <span aria-hidden="true" className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] bg-black/[0.06] text-[#333333] dark:bg-white/[0.06] dark:text-[#DCDCDC]">
                  {card.icon}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12.5px] leading-[1.2] font-medium tracking-[-0.015em] text-[#141414] dark:text-[#FAFAFA]">
                    {card.label}
                  </span>
                  {card.meta && (
                    <span className="shrink-0 text-[10.5px] leading-none text-[#666666] tabular-nums dark:text-[#9E9E9E]">
                      {card.meta}
                    </span>
                  )}
                </div>
                {card.subtitle && (
                  <p className="mt-[3px] truncate text-[11px] leading-[1.2] text-[#666666] dark:text-[#A0A0A0]">
                    {card.subtitle}
                  </p>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
