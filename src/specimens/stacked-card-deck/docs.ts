import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless Stacked Card Deck layout component where 3 flat dark-gray cards convey physical Z-depth purely through a neutral tonal ladder (#2A2A2A → #222222 → #1B1B1B) and stepped scale/offset—zero borders, zero drop shadows—expanding symmetrically into an evenly spaced list via staggered per-card 2nd-order springs, and letting the user click any expanded card to promote it cleanly to the front as the deck collapses. Support optional icon, subtitle, and right-aligned index/meta slots cleanly, fading tucked-card interiors to 0 opacity so back cards never peek underneath. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing card/notification/popover primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark ladder (#2A2A2A / #222222 / #1B1B1B stacked ↔ #242424 expanded) or map to my existing theme tokens, (b) whether clicking an expanded card should promote it to the front while collapsing (default) or trigger a custom onSelect action, and (c) which optional slots (icon / subtitle / meta) to render inside each card. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure tonal Z-depth, strictly neutral R = G = B, zero strokes/shadows)
- Deck container: relative flex h-[188px] w-[244px] max-w-full items-center justify-center (fits cleanly on both desktop and mobile stages).
- Each card: absolute flex h-[54px] w-full items-center rounded-[14px] px-3 text-left, focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40.
- Pure tonal depth ladder (no borders, no box-shadow):
  - Collapsed (by rank 0 / 1 / 2): background #2A2A2A (front) → #222222 (mid) → #1B1B1B (back), zIndex 30 / 20 / 10, Y offset -8px / +3px / +13px, scale 1.00 / 0.93 / 0.86.
  - Collapsed desktop hover breath (non-touch only): gently fans Y offsets to -11px / +4px / +18px as subtle click anticipation.
  - Expanded: all 3 cards equalize to #242424 (desktop hover #2B2B2B), Y offset -63px / 0px / +63px (crisp 9px gap between 54px cards), scale 1.00.
- Clean occluded content fade: fade the entire interior content wrapper opacity to 0 for tucked non-front cards (expanded || rank === 0 ? 1 : 0 over 180ms) so multi-line titles, subtitles, or icons never peek beneath the front card's bottom edge.
- Optional structured slots inside each card: optional 28×28 rounded-[8px] bg-white/[0.06] leading icon badge, single-line title (12.5px font-medium text-[#FAFAFA]), optional truncated 1-line subtitle (11px text-[#888888]), and optional right-aligned meta/index (10.5px tabular-nums text-[#707070]).

2. Staggered Per-Card 2nd-Order Spring Engine & Zero-Flash Front Promotion
- Track each card's (y, yVel, scale, scaleVel) in a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s). Keep React's inline style.transform constant after initial SSR render so re-renders never overwrite live rAF transforms.
- Stagger stiffness cleanly by rank: k = 360 - rank * 32, damping = 2 * sqrt(k) * 0.76, so the front card leads briskly and deeper cards follow with organic weight and subtle micro-overshoot.
- Zero-flash promotion: when expanded (cards have a 9px non-overlapping gap), clicking any card immediately moves it to index 0 (zIndex 30) and sets expanded = false; because cards do not overlap at click time, raising zIndex has zero visual pop, and the chosen card glides smoothly to the front while the other two tuck cleanly behind it.
- Sleep the rAF loop once all cards settle; snap instantaneously under prefers-reduced-motion: reduce.

3. Accessibility & Keyboard Interaction
- Render each card as a semantic <button type="button"> (tabIndex 0 when expanded or front card, -1 when tucked behind; aria-expanded on the front card). Support Enter/Space to toggle/select, Escape to collapse, and clicking outside the expanded cards to collapse.

4. Check
- Stacked deck displays crisp 3-step borderless tonal depth (#2A2A2A / #222222 / #1B1B1B) with zero borders or shadows and crisp single/two-line card content; desktop hovering breathes the stack open slightly; clicking fans all 3 cards symmetrically apart; clicking any expanded card promotes it smoothly to the front with zero z-index flicker.`,
  code: `"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface DeckCardItem {
  id: string;
  label: string;
  subtitle?: string;
  meta?: string;
  icon?: React.ReactNode;
}

export interface StackedCardDeckProps {
  items: readonly DeckCardItem[];
  defaultExpanded?: boolean;
  onSelectFront?: (item: DeckCardItem) => void;
  className?: string;
}

const STACKED_TONES = ["#2A2A2A", "#222222", "#1B1B1B"] as const;
const STACKED_Y = [-8, 3, 13] as const;
const STACKED_Y_HOVER = [-11, 4, 18] as const;
const STACKED_SCALE = [1, 0.93, 0.86] as const;
const EXPANDED_Y = [-63, 0, 63] as const;

interface CardSpring {
  y: number;
  yVel: number;
  targetY: number;
  scale: number;
  scaleVel: number;
  targetScale: number;
  stiffness: number;
  damp: number;
}

export function StackedCardDeck({
  items,
  defaultExpanded = false,
  onSelectFront,
  className = "",
}: StackedCardDeckProps) {
  const deckItems = useMemo(() => items.slice(0, 3), [items]);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [order, setOrder] = useState<string[]>(() => deckItems.map((c) => c.id));
  const [isStackHovered, setIsStackHovered] = useState(false);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);

  const initialTransformsRef = useRef<Record<string, string>>(
    Object.fromEntries(
      deckItems.map((card, i) => [
        card.id,
        \`translate3d(0px, \${defaultExpanded ? EXPANDED_Y[i] ?? 0 : STACKED_Y[i] ?? 13}px, 0) scale(\${defaultExpanded ? 1 : STACKED_SCALE[i] ?? 0.86})\`,
      ])
    )
  );

  const cardElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const springsRef = useRef<Record<string, CardSpring>>(
    Object.fromEntries(
      deckItems.map((card, rank) => {
        const k = 360 - rank * 32;
        const initY = defaultExpanded ? EXPANDED_Y[rank] ?? 0 : STACKED_Y[rank] ?? 13;
        const initScale = defaultExpanded ? 1 : STACKED_SCALE[rank] ?? 0.86;
        return [
          card.id,
          {
            y: initY,
            yVel: 0,
            targetY: initY,
            scale: initScale,
            scaleVel: 0,
            targetScale: initScale,
            stiffness: k,
            damp: 2 * Math.sqrt(k) * 0.76,
          },
        ];
      })
    )
  );
  const wakeRef = useRef<() => void>(() => {});

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyCardTransforms = useCallback(() => {
    const springs = springsRef.current;
    for (const card of deckItems) {
      const el = cardElsRef.current[card.id];
      const sp = springs[card.id];
      if (el && sp) {
        el.style.transform = \`translate3d(0px, \${sp.y.toFixed(2)}px, 0) scale(\${sp.scale.toFixed(4)})\`;
      }
    }
  }, [deckItems]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const springs = springsRef.current;
      const reduced = isReducedMotion();
      let anyMoving = false;

      for (const card of deckItems) {
        const sp = springs[card.id];
        if (!sp) continue;

        if (reduced) {
          sp.y = sp.targetY;
          sp.scale = sp.targetScale;
          sp.yVel = sp.scaleVel = 0;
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

      applyCardTransforms();

      if (anyMoving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    applyCardTransforms();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [deckItems, applyCardTransforms]);

  useEffect(() => {
    const springs = springsRef.current;
    const hoverFan = !expanded && isStackHovered;

    order.forEach((id, rank) => {
      const sp = springs[id];
      if (!sp) return;
      const k = 360 - rank * 32;
      sp.stiffness = k;
      sp.damp = 2 * Math.sqrt(k) * 0.76;
      sp.targetY = expanded
        ? EXPANDED_Y[rank] ?? 0
        : hoverFan
          ? STACKED_Y_HOVER[rank] ?? 18
          : STACKED_Y[rank] ?? 13;
      sp.targetScale = expanded ? 1 : STACKED_SCALE[rank] ?? 0.86;
    });

    if (isReducedMotion()) {
      for (const id of order) {
        const sp = springs[id];
        if (!sp) continue;
        sp.y = sp.targetY;
        sp.scale = sp.targetScale;
        sp.yVel = sp.scaleVel = 0;
      }
      applyCardTransforms();
      return;
    }

    wakeRef.current();
  }, [expanded, order, isStackHovered, applyCardTransforms]);

  const handleCardActivate = (card: DeckCardItem) => {
    if (!expanded) {
      setExpanded(true);
      return;
    }
    setOrder((prev) => (prev[0] === card.id ? prev : [card.id, ...prev.filter((id) => id !== card.id)]));
    setExpanded(false);
    setHoveredCardId(null);
    onSelectFront?.(card);
  };

  return (
    <div
      role="region"
      aria-label="Stacked card deck"
      onKeyDown={(e) => {
        if (expanded && e.key === "Escape") {
          e.preventDefault();
          setExpanded(false);
        }
      }}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setIsStackHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") {
          setIsStackHovered(false);
          setHoveredCardId(null);
        }
      }}
      className={\`relative flex h-[188px] w-[244px] max-w-full items-center justify-center select-none \${className}\`}
    >
      {deckItems.map((card) => {
        const rank = Math.max(0, order.indexOf(card.id));
        const isFront = rank === 0;
        const showText = expanded || isFront;
        const isCardHovered = expanded && hoveredCardId === card.id;
        const bg = expanded
          ? isCardHovered
            ? "#2B2B2B"
            : "#242424"
          : STACKED_TONES[rank] ?? "#1B1B1B";

        return (
          <button
            key={card.id}
            ref={(el) => {
              cardElsRef.current[card.id] = el;
            }}
            type="button"
            tabIndex={expanded || isFront ? 0 : -1}
            aria-expanded={isFront ? expanded : undefined}
            aria-label={
              expanded
                ? \`Select \${card.label} and collapse deck\`
                : \`Expand stacked card deck (\${card.label})\`
            }
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch") setHoveredCardId(card.id);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== "touch") setHoveredCardId((cur) => (cur === card.id ? null : cur));
            }}
            onClick={() => handleCardActivate(card)}
            className="absolute flex h-[54px] w-full cursor-pointer items-center rounded-[14px] px-3 text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40"
            style={{
              zIndex: 30 - rank * 10,
              backgroundColor: bg,
              transform: initialTransformsRef.current[card.id],
              willChange: "transform",
            }}
          >
            <div
              className="flex w-full items-center gap-[10px] transition-opacity duration-180 motion-reduce:transition-none"
              style={{ opacity: showText ? 1 : 0 }}
            >
              {card.icon ? (
                <span
                  aria-hidden="true"
                  className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] bg-white/[0.06] text-[#DCDCDC]"
                >
                  {card.icon}
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12.5px] leading-[1.2] font-medium tracking-[-0.015em] text-[#FAFAFA]">
                    {card.label}
                  </span>
                  {card.meta ? (
                    <span className="shrink-0 text-[10.5px] leading-none text-[#707070] tabular-nums">
                      {card.meta}
                    </span>
                  ) : null}
                </div>
                {card.subtitle ? (
                  <p className="mt-[3px] truncate text-[11px] leading-[1.2] text-[#888888]">
                    {card.subtitle}
                  </p>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}`,
};
