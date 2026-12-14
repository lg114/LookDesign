"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calendar, MessageCircle, Package, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

interface DeckCardItem {
  id: string;
  label: string;
  subtitle: string;
  meta: string;
  Icon: LucideIcon;
}

const DECK_CARDS: readonly DeckCardItem[] = [
  {
    id: "design",
    label: "Team Sync",
    subtitle: "10:30 · Room 4B",
    meta: "now",
    Icon: Calendar,
  },
  {
    id: "motion",
    label: "Maya Lin",
    subtitle: "Sent updated wireframes",
    meta: "4m",
    Icon: MessageCircle,
  },
  {
    id: "layout",
    label: "Order #4821",
    subtitle: "Arriving today by 5 PM",
    meta: "1h",
    Icon: Package,
  },
] as const;

// Collapsed tonal ladder (front -> mid -> back, zero strokes/shadows)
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

function makeInitialSprings(): Record<string, CardSpring> {
  const map: Record<string, CardSpring> = {};
  DECK_CARDS.forEach((card, rank) => {
    const k = 360 - rank * 32;
    map[card.id] = {
      y: STACKED_Y[rank],
      yVel: 0,
      targetY: STACKED_Y[rank],
      scale: STACKED_SCALE[rank],
      scaleVel: 0,
      targetScale: STACKED_SCALE[rank],
      stiffness: k,
      damp: springDamp(k, 0.76),
    };
  });
  return map;
}

export function StackedCardDeck({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [expanded, setExpanded] = useState(false);
  const [order, setOrder] = useState<string[]>(() => DECK_CARDS.map((c) => c.id));
  const [isStackHovered, setIsStackHovered] = useState(false);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);

  const deckRef = useRef<HTMLDivElement | null>(null);
  const cardElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const springsRef = useRef<Record<string, CardSpring>>(makeInitialSprings());
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);

  const applyCardTransforms = useCallback(() => {
    const springs = springsRef.current;
    for (const card of DECK_CARDS) {
      const el = cardElsRef.current[card.id];
      const sp = springs[card.id];
      if (el && sp) {
        el.style.transform = `translate3d(0px, ${sp.y.toFixed(2)}px, 0) scale(${sp.scale.toFixed(4)})`;
      }
    }
  }, []);

  const snapSpringsToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (const card of DECK_CARDS) {
      const sp = springs[card.id];
      if (!sp) continue;
      sp.y = sp.targetY;
      sp.scale = sp.targetScale;
      sp.yVel = 0;
      sp.scaleVel = 0;
    }
    applyCardTransforms();
  }, [applyCardTransforms]);

  const restoreFocusToFront = useCallback((frontId: string | undefined) => {
    if (!frontId) return;
    const deckEl = deckRef.current;
    const activeEl = document.activeElement;
    if (!deckEl || !activeEl || !deckEl.contains(activeEl)) return;
    const frontEl = cardElsRef.current[frontId];
    if (frontEl && activeEl !== frontEl) {
      frontEl.focus({ preventScroll: true });
    }
  }, []);

  // Initialize card transforms imperatively before first paint so React never overwrites live rAF transforms
  useLayoutEffect(() => {
    applyCardTransforms();
  }, [applyCardTransforms]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and snap springs immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapSpringsToTargets();
    }
  }, [reducedMotion, snapSpringsToTargets]);

  // Reset hover state cleanly whenever interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setIsStackHovered(false);
      setHoveredCardId(null);
    }
  }, [interactive]);

  // Demand-driven per-card 2nd-order spring simulation
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const springs = springsRef.current;
      let anyMoving = false;

      for (const card of DECK_CARDS) {
        const sp = springs[card.id];
        if (!sp) continue;

        if (reducedRef.current) {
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

      if (anyMoving) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyCardTransforms]);

  // Update spring targets whenever expanded, card order, or collapsed hover breath changes
  useEffect(() => {
    const springs = springsRef.current;
    const hoverFan = interactive && !expanded && isStackHovered;

    order.forEach((id, rank) => {
      const sp = springs[id];
      if (!sp) return;
      const k = 360 - rank * 32;
      sp.stiffness = k;
      sp.damp = springDamp(k, 0.76);
      sp.targetY = expanded
        ? EXPANDED_Y[rank]
        : hoverFan
          ? STACKED_Y_HOVER[rank]
          : STACKED_Y[rank];
      sp.targetScale = expanded ? 1 : STACKED_SCALE[rank];
    });

    if (reducedMotion) {
      snapSpringsToTargets();
      return;
    }

    wakeRef.current();
  }, [expanded, order, interactive, isStackHovered, reducedMotion, snapSpringsToTargets]);

  // Autonomous gallery choreography: expand -> promote next card & collapse
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setExpanded(false);
        setOrder(DECK_CARDS.map((c) => c.id));
      }
      return;
    }

    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        if (step % 2 === 0) {
          setExpanded(true);
          step += 1;
          schedule(1900);
        } else {
          setOrder((prev) => [prev[1], prev[2], prev[0]]);
          setExpanded(false);
          step += 1;
          schedule(1500);
        }
      }, delayMs);
    };

    schedule(600);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  const handleCardActivate = (cardId: string) => {
    if (!interactive) return;
    stopAutoDemo();

    if (!expanded) {
      setExpanded(true);
      return;
    }

    const nextOrder =
      order[0] === cardId ? order : [cardId, ...order.filter((id) => id !== cardId)];
    setOrder(nextOrder);
    setExpanded(false);
    setHoveredCardId(null);
    restoreFocusToFront(nextOrder[0]);
  };

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
      onClick={(e) => {
        if (!interactive || !expanded) return;
        e.stopPropagation();
        stopAutoDemo();
        setExpanded(false);
        setHoveredCardId(null);
        restoreFocusToFront(order[0]);
      }}
      onKeyDown={(e) => {
        if (!interactive || !expanded) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          stopAutoDemo();
          setExpanded(false);
          setHoveredCardId(null);
          restoreFocusToFront(order[0]);
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
          e.preventDefault();
          stopAutoDemo();
          const activeEl = document.activeElement;
          const currentRank = order.findIndex((id) => cardElsRef.current[id] === activeEl);
          let nextRank = 0;
          if (e.key === "Home") {
            nextRank = 0;
          } else if (e.key === "End") {
            nextRank = order.length - 1;
          } else if (e.key === "ArrowDown") {
            nextRank = currentRank === -1 ? 0 : (currentRank + 1) % order.length;
          } else {
            nextRank = currentRank === -1 ? order.length - 1 : (currentRank - 1 + order.length) % order.length;
          }
          const nextId = order[nextRank];
          if (nextId) cardElsRef.current[nextId]?.focus();
        }
      }}
    >
      <div
        ref={deckRef}
        role="region"
        aria-label="Stacked card deck"
        data-testid="stacked-card-deck"
        data-expanded={expanded ? "true" : "false"}
        onPointerEnter={(e) => {
          if (interactive && e.pointerType !== "touch") setIsStackHovered(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") {
            setIsStackHovered(false);
            setHoveredCardId(null);
          }
        }}
        className="relative flex h-[188px] w-[244px] max-w-full items-center justify-center"
      >
        {DECK_CARDS.map((card) => {
          const rank = order.indexOf(card.id);
          const isFront = rank === 0;
          const showText = expanded || isFront;
          const isCardHovered = interactive && expanded && hoveredCardId === card.id;
          const bg = expanded
            ? isCardHovered
              ? "#2B2B2B"
              : "#242424"
            : STACKED_TONES[rank] ?? "#1B1B1B";
          const Icon = card.Icon;

          return (
            <button
              key={card.id}
              ref={(el) => {
                cardElsRef.current[card.id] = el;
              }}
              type="button"
              data-testid={`deck-card-${card.id}`}
              data-rank={rank}
              disabled={!interactive}
              tabIndex={interactive ? (expanded || isFront ? 0 : -1) : -1}
              aria-expanded={isFront ? expanded : undefined}
              aria-label={
                expanded
                  ? `Select ${card.label} and collapse deck`
                  : `Expand stacked card deck (${card.label})`
              }
              onPointerEnter={(e) => {
                if (interactive && e.pointerType !== "touch") setHoveredCardId(card.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "touch") setHoveredCardId((cur) => (cur === card.id ? null : cur));
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleCardActivate(card.id);
              }}
              className={`absolute flex h-[54px] w-full items-center rounded-[14px] px-3 text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              }`}
              style={{
                zIndex: 30 - rank * 10,
                backgroundColor: bg,
                willChange: "transform",
              }}
            >
              <div
                className="flex w-full items-center gap-[10px] transition-opacity duration-180 motion-reduce:transition-none"
                style={{ opacity: showText ? 1 : 0 }}
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] bg-white/[0.06] text-[#DCDCDC]"
                >
                  <Icon className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[12.5px] leading-[1.2] font-medium tracking-[-0.015em] text-[#FAFAFA]">
                      {card.label}
                    </span>
                    <span className="shrink-0 text-[10.5px] leading-none text-[#9E9E9E] tabular-nums">
                      {card.meta}
                    </span>
                  </div>
                  <p className="mt-[3px] truncate text-[11px] leading-[1.2] text-[#A0A0A0]">
                    {card.subtitle}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
