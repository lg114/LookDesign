"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface MinimapTocSection {
  id: string;
  title: string;
  body: string;
  /** `0` for primary sections, `1` for nested subsections (shorter resting tick). */
  level?: 0 | 1;
}

export interface MinimapTocRailHandle {
  /** Imperatively preview a rail hover/scrub position (`null` hides the tooltip and wave). */
  setPreviewIndex: (index: number | null, scrollTo?: boolean) => void;
  /** Scroll smoothly to a section index. */
  scrollToIndex: (index: number) => void;
  reset: () => void;
}

export interface MinimapTocRailProps {
  sections?: readonly MinimapTocSection[];
  defaultActiveIndex?: number;
  onActiveChange?: (index: number, section: MinimapTocSection) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MinimapTocRailHandle>;
}

const DEFAULT_SECTIONS: readonly MinimapTocSection[] = [
  {
    id: "overview",
    title: "Overview",
    body: "Quiet navigation keeps long documents legible without crowding the margin.",
    level: 0,
  },
  {
    id: "scale",
    title: "Scale",
    body: "Type size steps calmly so hierarchy reads clearly at a single glance.",
    level: 0,
  },
  {
    id: "spacing",
    title: "Spacing",
    body: "Consistent vertical rhythm separates sections without extra divider rules.",
    level: 1,
  },
  {
    id: "motion",
    title: "Motion",
    body: "Spring interpolation links scroll progress directly to the outline rail.",
    level: 0,
  },
  {
    id: "spring",
    title: "Spring",
    body: "Critically damped settling avoids distracting bounce on quick jumps.",
    level: 1,
  },
  {
    id: "focus",
    title: "Focus",
    body: "Keyboard arrows move cleanly between headings with synced active state.",
    level: 0,
  },
];

const SLOT_H = 20;
const RAIL_PAD_Y = 8;
const GAUSS_SIGMA_PX = 28;

const TICK_K = 420;
const TICK_DAMP = 2 * Math.sqrt(TICK_K) * 0.78;
const LABEL_K = 440;
const LABEL_DAMP = 2 * Math.sqrt(LABEL_K) * 0.86;
const SCROLL_K = 240;
const SCROLL_DAMP = 2 * Math.sqrt(SCROLL_K) * 0.92;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  val: number,
  vel: number,
  target: number,
  k: number,
  damp: number,
  dt: number
): [number, number] {
  const nextVel = vel + ((target - val) * k - vel * damp) * dt;
  return [val + nextVel * dt, nextVel];
}

function tickBaseWidth(level: 0 | 1): number {
  return level === 1 ? 10 : 16;
}

export function MinimapTocRail({
  sections = DEFAULT_SECTIONS,
  defaultActiveIndex = 0,
  onActiveChange,
  disabled = false,
  className = "",
  ref,
}: MinimapTocRailProps) {
  const safeSections = sections.length > 0 ? sections : DEFAULT_SECTIONS;
  const count = safeSections.length;
  const initIdx = clamp(defaultActiveIndex, 0, count - 1);

  const [activeIndex, setActiveIndex] = useState(initIdx);
  const [tooltipTitle, setTooltipTitle] = useState(safeSections[initIdx].title);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const articleWrapRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const railRef = useRef<HTMLDivElement | null>(null);
  const tickBarRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tickBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const activeIdxRef = useRef(initIdx);
  const onActiveChangeRef = useRef(onActiveChange);
  const reducedRef = useRef(false);
  const scrubbingRef = useRef(false);
  const hoverPointerYRef = useRef<number | null>(null);
  const hoveredIdxRef = useRef<number | null>(null);
  const autoScrollRef = useRef(false);
  const scrollTargetRef = useRef(0);
  const scrollVelRef = useRef(0);
  const wakeRef = useRef<() => void>(() => {});

  const physRef = useRef<{
    widths: number[];
    widthVels: number[];
    tones: number[];
    toneVels: number[];
    labelY: number;
    labelYVel: number;
    labelAlpha: number;
    labelAlphaVel: number;
  }>({
    widths: safeSections.map((s, i) => tickBaseWidth(s.level ?? 0) + (i === initIdx ? 8 : 0)),
    widthVels: safeSections.map(() => 0),
    tones: safeSections.map((_, i) => (i === initIdx ? 1 : 0)),
    toneVels: safeSections.map(() => 0),
    labelY: RAIL_PAD_Y + initIdx * SLOT_H + SLOT_H / 2,
    labelYVel: 0,
    labelAlpha: 0,
    labelAlphaVel: 0,
  });

  useEffect(() => {
    onActiveChangeRef.current = onActiveChange;
  }, [onActiveChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const setActive = useCallback(
    (next: number) => {
      const clamped = clamp(next, 0, count - 1);
      if (clamped === activeIdxRef.current) return;
      activeIdxRef.current = clamped;
      setActiveIndex(clamped);
      onActiveChangeRef.current?.(clamped, safeSections[clamped]);
    },
    [count, safeSections]
  );

  const computeSectionScrollTop = useCallback((idx: number): number => {
    const container = scrollRef.current;
    const el = sectionRefs.current[idx];
    if (!container || !el) return 0;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    if (idx === 0) return 0;
    if (idx === count - 1) return maxScroll;
    return clamp(el.offsetTop - 22, 0, maxScroll);
  }, [count]);

  const paintAll = useCallback(() => {
    const p = physRef.current;
    for (let i = 0; i < count; i++) {
      const bar = tickBarRefs.current[i];
      if (!bar) continue;
      const w = Math.max(6, p.widths[i]);
      const tone = clamp(p.tones[i], 0, 1);
      // Pure neutral opacity progression adapts cleanly to both light and dark surfaces
      const h = lerp(2, 2.5, Math.max(0, (tone - 0.35) / 0.65));
      bar.style.width = `${w.toFixed(2)}px`;
      bar.style.height = `${h.toFixed(2)}px`;
      bar.style.opacity = lerp(0.24, 1, tone).toFixed(3);
    }

    if (tooltipRef.current) {
      const alpha = clamp(p.labelAlpha, 0, 1);
      const shiftX = (1 - alpha) * 4;
      tooltipRef.current.style.opacity = alpha.toFixed(3);
      tooltipRef.current.style.transform = `translate(${shiftX.toFixed(2)}px, ${p.labelY.toFixed(2)}px) translateY(-50%)`;
    }
    if (articleWrapRef.current) {
      const alpha = clamp(p.labelAlpha, 0, 1);
      articleWrapRef.current.style.opacity = lerp(1, 0.42, alpha).toFixed(3);
    }
  }, [count]);

  const computeTickTargets = useCallback(() => {
    const py = hoverPointerYRef.current;
    const widthTargets: number[] = [];
    const toneTargets: number[] = [];

    for (let i = 0; i < count; i++) {
      const level = safeSections[i].level ?? 0;
      const baseW = tickBaseWidth(level);
      const centerY = RAIL_PAD_Y + i * SLOT_H + SLOT_H / 2;
      const isActive = i === activeIdxRef.current;
      let gauss = 0;
      if (py !== null) {
        const d = (py - centerY) / GAUSS_SIGMA_PX;
        gauss = Math.exp(-d * d * 1.6);
      }
      widthTargets.push(baseW + gauss * 12 + (isActive ? 8 : 0));
      toneTargets.push(isActive ? 1 : Math.min(0.92, gauss * 0.88));
    }
    return { widthTargets, toneTargets };
  }, [count, safeSections]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = physRef.current;
      const { widthTargets, toneTargets } = computeTickTargets();
      const targetIdx = hoveredIdxRef.current;
      const labelYTarget =
        targetIdx !== null
          ? RAIL_PAD_Y + targetIdx * SLOT_H + SLOT_H / 2
          : RAIL_PAD_Y + activeIdxRef.current * SLOT_H + SLOT_H / 2;
      const labelAlphaTarget = targetIdx !== null ? 1 : 0;

      if (reducedRef.current) {
        for (let i = 0; i < count; i++) {
          p.widths[i] = widthTargets[i];
          p.widthVels[i] = 0;
          p.tones[i] = toneTargets[i];
          p.toneVels[i] = 0;
        }
        p.labelY = labelYTarget;
        p.labelYVel = 0;
        p.labelAlpha = labelAlphaTarget;
        p.labelAlphaVel = 0;
        if (autoScrollRef.current && scrollRef.current) {
          scrollRef.current.scrollTop = scrollTargetRef.current;
          autoScrollRef.current = false;
          scrollVelRef.current = 0;
        }
        paintAll();
        lastTs = 0;
        return;
      }

      let moving = false;

      for (let i = 0; i < count; i++) {
        [p.widths[i], p.widthVels[i]] = stepSpring(
          p.widths[i],
          p.widthVels[i],
          widthTargets[i],
          TICK_K,
          TICK_DAMP,
          dt
        );
        if (Math.abs(widthTargets[i] - p.widths[i]) < 0.08 && Math.abs(p.widthVels[i]) < 0.6) {
          p.widths[i] = widthTargets[i];
          p.widthVels[i] = 0;
        } else {
          moving = true;
        }

        [p.tones[i], p.toneVels[i]] = stepSpring(
          p.tones[i],
          p.toneVels[i],
          toneTargets[i],
          TICK_K,
          TICK_DAMP,
          dt
        );
        if (Math.abs(toneTargets[i] - p.tones[i]) < 0.006 && Math.abs(p.toneVels[i]) < 0.04) {
          p.tones[i] = toneTargets[i];
          p.toneVels[i] = 0;
        } else {
          moving = true;
        }
      }

      [p.labelY, p.labelYVel] = stepSpring(p.labelY, p.labelYVel, labelYTarget, LABEL_K, LABEL_DAMP, dt);
      if (Math.abs(labelYTarget - p.labelY) < 0.1 && Math.abs(p.labelYVel) < 0.6) {
        p.labelY = labelYTarget;
        p.labelYVel = 0;
      } else {
        moving = true;
      }

      [p.labelAlpha, p.labelAlphaVel] = stepSpring(
        p.labelAlpha,
        p.labelAlphaVel,
        labelAlphaTarget,
        360,
        2 * Math.sqrt(360) * 0.9,
        dt
      );
      if (Math.abs(labelAlphaTarget - p.labelAlpha) < 0.008 && Math.abs(p.labelAlphaVel) < 0.05) {
        p.labelAlpha = labelAlphaTarget;
        p.labelAlphaVel = 0;
      } else {
        moving = true;
      }

      if (autoScrollRef.current && scrollRef.current) {
        const cur = scrollRef.current.scrollTop;
        const [nextScroll, nextVel] = stepSpring(
          cur,
          scrollVelRef.current,
          scrollTargetRef.current,
          SCROLL_K,
          SCROLL_DAMP,
          dt
        );
        scrollVelRef.current = nextVel;
        if (Math.abs(scrollTargetRef.current - nextScroll) < 0.6 && Math.abs(nextVel) < 4) {
          scrollRef.current.scrollTop = scrollTargetRef.current;
          scrollVelRef.current = 0;
          autoScrollRef.current = false;
        } else {
          scrollRef.current.scrollTop = nextScroll;
          moving = true;
        }
      }

      paintAll();

      if (moving) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [computeTickTargets, count, paintAll]);

  const jumpToIndex = useCallback(
    (idx: number, instant = false) => {
      const clamped = clamp(idx, 0, count - 1);
      setActive(clamped);
      const targetTop = computeSectionScrollTop(clamped);
      scrollTargetRef.current = targetTop;
      if (instant || reducedRef.current) {
        autoScrollRef.current = false;
        scrollVelRef.current = 0;
        if (scrollRef.current) scrollRef.current.scrollTop = targetTop;
        wakeRef.current();
        return;
      }
      autoScrollRef.current = true;
      wakeRef.current();
    },
    [computeSectionScrollTop, count, setActive]
  );

  const updatePointerFromY = useCallback(
    (clientY: number, alsoScroll: boolean) => {
      const rail = railRef.current;
      if (!rail) return;
      const rect = rail.getBoundingClientRect();
      const localY = clientY - rect.top;
      hoverPointerYRef.current = localY;
      const rawIdx = Math.floor((localY - RAIL_PAD_Y) / SLOT_H);
      const idx = clamp(rawIdx, 0, count - 1);
      if (hoveredIdxRef.current !== idx) {
        hoveredIdxRef.current = idx;
        setTooltipTitle(safeSections[idx].title);
      }
      if (alsoScroll) {
        jumpToIndex(idx, false);
      } else {
        wakeRef.current();
      }
    },
    [count, jumpToIndex, safeSections]
  );

  const clearHover = useCallback(() => {
    hoverPointerYRef.current = null;
    hoveredIdxRef.current = null;
    wakeRef.current();
  }, []);

  const handleScroll = useCallback(() => {
    if (autoScrollRef.current || scrubbingRef.current) return;
    const container = scrollRef.current;
    if (!container) return;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    if (maxScroll <= 1) {
      setActive(0);
      wakeRef.current();
      return;
    }
    if (container.scrollTop >= maxScroll - 4) {
      setActive(count - 1);
      wakeRef.current();
      return;
    }
    const probeY = container.scrollTop + 46;
    let best = 0;
    for (let i = 0; i < count; i++) {
      const el = sectionRefs.current[i];
      if (el && el.offsetTop <= probeY) best = i;
    }
    setActive(best);
    wakeRef.current();
  }, [count, setActive]);

  useImperativeHandle(
    ref,
    () => ({
      setPreviewIndex(index, scrollTo = true) {
        if (index === null) {
          clearHover();
          return;
        }
        const clamped = clamp(index, 0, count - 1);
        hoverPointerYRef.current = RAIL_PAD_Y + clamped * SLOT_H + SLOT_H / 2;
        hoveredIdxRef.current = clamped;
        setTooltipTitle(safeSections[clamped].title);
        if (scrollTo) {
          jumpToIndex(clamped, false);
        } else {
          wakeRef.current();
        }
      },
      scrollToIndex(index) {
        jumpToIndex(index, false);
      },
      reset() {
        scrubbingRef.current = false;
        hoverPointerYRef.current = null;
        hoveredIdxRef.current = null;
        setActive(initIdx);
        jumpToIndex(initIdx, true);
      },
    }),
    [clearHover, count, initIdx, jumpToIndex, safeSections, setActive]
  );

  const railHeight = RAIL_PAD_Y * 2 + count * SLOT_H;

  return (
    <div
      data-testid="minimap-toc-rail"
      data-active-index={activeIndex}
      className={`relative flex h-[192px] w-[264px] max-w-full items-center gap-[10px] select-none ${className}`}
    >
      {/* Scrollable minimal article column with soft top/bottom alpha mask */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={(e) => {
          if (disabled) return;
          autoScrollRef.current = false;
          scrollVelRef.current = 0;
          e.stopPropagation();
        }}
        onPointerDown={() => {
          autoScrollRef.current = false;
          scrollVelRef.current = 0;
        }}
        className="h-full min-w-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,#000_14%,#000_82%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_14%,#000_82%,transparent_100%)]"
      >
        <div ref={articleWrapRef} className="flex flex-col gap-[22px] pt-[24px] pb-[108px] pr-[6px]">
          {safeSections.map((section, idx) => {
            const isActive = idx === activeIndex;
            const isNested = (section.level ?? 0) === 1;
            return (
              <section
                key={section.id}
                ref={(el) => {
                  sectionRefs.current[idx] = el;
                }}
                className={isNested ? "pl-[8px]" : ""}
              >
                <h3
                  className={`m-0 leading-[1.3] tracking-[-0.015em] transition-colors duration-200 ease-out motion-reduce:transition-none ${
                    isNested ? "text-[12px] font-medium" : "text-[13px] font-semibold"
                  } ${
                    isActive
                      ? "text-[#111111] dark:text-[#FAFAFA]"
                      : isNested
                        ? "text-[#6E6E6E] dark:text-[#A8A8A8]"
                        : "text-[#4A4A4A] dark:text-[#CFCFCF]"
                  }`}
                >
                  {section.title}
                </h3>
                <p className="mt-[4px] mb-0 text-[11.5px] leading-[1.48] tracking-[-0.008em] text-[#737373] dark:text-[#8E8E8E]">
                  {section.body}
                </p>
              </section>
            );
          })}
        </div>
      </div>

      {/* Right-aligned Gaussian minimap rail */}
      <nav
        aria-label="Table of contents"
        className="relative flex shrink-0 items-center justify-end"
      >
        <div
          ref={railRef}
          onPointerEnter={(e) => {
            if (disabled || e.pointerType === "touch") return;
            updatePointerFromY(e.clientY, false);
          }}
          onPointerMove={(e) => {
            if (disabled) return;
            if (scrubbingRef.current) {
              updatePointerFromY(e.clientY, true);
            } else if (e.pointerType !== "touch") {
              updatePointerFromY(e.clientY, false);
            }
          }}
          onPointerDown={(e) => {
            if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
            scrubbingRef.current = true;
            updatePointerFromY(e.clientY, true);
          }}
          onPointerUp={(e) => {
            if (!scrubbingRef.current) return;
            scrubbingRef.current = false;
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {}
            if (e.pointerType === "touch") clearHover();
          }}
          onPointerCancel={() => {
            scrubbingRef.current = false;
            clearHover();
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "touch" || scrubbingRef.current) return;
            clearHover();
          }}
          className={`relative flex w-[40px] flex-col items-end ${
            disabled ? "pointer-events-none" : "cursor-ns-resize"
          }`}
          style={{
            height: `${railHeight}px`,
            paddingTop: `${RAIL_PAD_Y}px`,
            paddingBottom: `${RAIL_PAD_Y}px`,
            touchAction: "none",
          }}
        >
          {/* Floating gliding section title pill */}
          <div
            ref={tooltipRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-[44px] z-20 whitespace-nowrap rounded-[7px] bg-[#EBEBEB] px-[8px] py-[4px] text-[11px] leading-none font-medium tracking-[-0.01em] text-[#111111] dark:bg-[#282828] dark:text-[#FAFAFA]"
            style={{ opacity: 0 }}
          >
            {tooltipTitle}
          </div>

          {safeSections.map((section, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={section.id}
                ref={(el) => {
                  tickBtnRefs.current[idx] = el;
                }}
                type="button"
                disabled={disabled}
                aria-label={`Jump to ${section.title}`}
                aria-current={isActive ? "location" : undefined}
                onFocus={() => {
                  if (disabled) return;
                  hoverPointerYRef.current = RAIL_PAD_Y + idx * SLOT_H + SLOT_H / 2;
                  hoveredIdxRef.current = idx;
                  setTooltipTitle(section.title);
                  wakeRef.current();
                }}
                onBlur={() => {
                  if (!scrubbingRef.current) clearHover();
                }}
                onKeyDown={(e) => {
                  if (disabled) return;
                  let next: number | null = null;
                  if (e.key === "ArrowDown") next = idx + 1;
                  else if (e.key === "ArrowUp") next = idx - 1;
                  else if (e.key === "Home") next = 0;
                  else if (e.key === "End") next = count - 1;
                  if (next === null) return;
                  e.preventDefault();
                  const clamped = clamp(next, 0, count - 1);
                  tickBtnRefs.current[clamped]?.focus();
                  jumpToIndex(clamped, false);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  jumpToIndex(idx, false);
                }}
                className="flex w-full shrink-0 cursor-pointer items-center justify-end rounded-[4px] border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:focus-visible:outline-white/45"
                style={{ height: `${SLOT_H}px` }}
              >
                <span
                  ref={(el) => {
                    tickBarRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="block rounded-full bg-[#171717] dark:bg-[#FAFAFA]"
                />
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
