import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone click-driven flat borderless dark-gray Spring Tab Pill (segmented control) with a 2nd-order physics spring indicator, velocity-driven capsule stretch, real-time opaque clip-path luminous text masking, an in-place ghost hover capsule, tactile press compression, and subtle coupled track inertia. Every color, spacing value, and spring constant below matches the live demo verbatim — adapt colors only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing tab/segmented-control primitives, design tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless low-contrast studio dark-gray palette (#0C0C0C track + #282828 pill + #FAFAFA luminous text) or bind to my existing theme tokens, (b) whether the tab items should be controlled (value + onChange) or uncontrolled (defaultValue), and (c) what tab labels and optional panel linkage (aria-controls / tabpanel) I need. Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral R = G = B, flat borderless tonal surfaces, zero strokes/gradients/shadows)
- Outer pill track: inline-flex rounded-full bg-[#0C0C0C] p-[4px] — completely borderless, separated from the surrounding surface purely by tonal depth.
- Ghost hover capsule (Layer 1, behind buttons, pointer-events-none): rounded-full bg-white/[0.045]. Ignore touch pointers (e.pointerType === "touch"). On first entry into the track from outside, snap immediately to the hovered tab's (left, width) with transition: none and fade opacity 0 → 1 in place (160ms cubic-bezier(0.22, 1, 0.36, 1)) so it never flies in from x = 0; while moving across tabs inside the track, glide smoothly (220ms cubic-bezier(0.22, 1, 0.36, 1)), dipping to opacity 0 over the active tab; on track exit, fade to opacity 0 in place without resetting transform/width.
- Interactive tab buttons (Layer 2, z-10): h-[38px] px-[15px] rounded-full text-[13.5px] font-medium leading-none tracking-[-0.015em] whitespace-nowrap; muted base ink text-white/[0.52] (text-white/[0.78] on non-touch hover), tactile press scale-[0.97], focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40.
- Opaque clipped active capsule + luminous ink (Layer 3, z-20, pointer-events-none, aria-hidden): exact duplicate tab row in #FAFAFA text on a borderless opaque #282828 fill (#303030 while active tab is pressed), clipped via clip-path: inset(pressY rightPx pressY leftPx round 999px). Because the #282828 fill is fully opaque, it completely masks the muted base text underneath—zero double-glyph subpixel fringe—while cleanly illuminating intermediate tab labels as the pill glides across them.

2. Click-Driven 2nd-Order Spring Physics, Velocity Stretch & Press Squeeze (No Dragging)
- Measure every tab's offsetLeft, offsetWidth, and track.offsetWidth in useLayoutEffect before first paint, plus re-sync via ResizeObserver and document.fonts.ready. Render a static active fallback style (bg-[#282828] text-[#FAFAFA]) on SSR until measured so there is zero layout jump.
- Demand-driven requestAnimationFrame loop (clamped dt <= 0.032s) runs:
  - Position & width springs: stiffness = 460, damping = 2 * sqrt(460) * 0.80 (~34.3) for snappy launch and crisp micro-overshoot.
  - Velocity-driven dynamic stretch (text stays 1:1 undistorted): compute stretch = min(15, |xVel| * 0.0085), expanding the clip-path window 60% on the trailing edge and 40% on the leading edge, clamped strictly inside [0, trackWidth].
  - Active press compression spring: stiffness = 520, damping = 2 * sqrt(520) * 0.86; holding pointerdown on the active tab smoothly insets the clipped capsule by 2px horizontally and 1.5px vertically and springs back on release.
  - Coupled outer-track inertia: on tab switch, inject shellVel += sign(dx) * min(30, |dx| * 0.19) into an outer-shell spring (stiffness = 380, damping = 2 * sqrt(380) * 0.82).
- Sleep the rAF loop once all springs settle; snap instantaneously with zero stretch/squeeze when prefers-reduced-motion: reduce is active.

3. Accessibility & Keyboard Interaction
- Standalone segmented control uses WAI-ARIA Radio Group semantics: role="radiogroup", role="radio", aria-checked, roving tabIndex (0 on selected, -1 on others), and ArrowLeft / ArrowRight / ArrowUp / ArrowDown (wrapping), Home, End keyboard navigation that moves focus and triggers the same spring transition. (If wired to dedicated content panels, switch to role="tablist" / role="tab" with aria-selected, id, aria-controls, and matching role="tabpanel" elements.)

4. Check
- Hovering a tab from outside fades the ghost pill in cleanly right behind that tab (never flying from x = 0), sliding across tabs glides smoothly, and leaving fades out in place; clicking distant tabs smoothly stretches the #282828 capsule mid-flight without distorting any glyphs, illuminates intermediate labels via clip-path, settles cleanly with zero text doubling, and snaps immediately under reduced motion.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export interface SpringTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface SpringTabPillProps<T extends string = string> {
  items: readonly SpringTabItem<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (nextId: T) => void;
  ariaLabel?: string;
  className?: string;
}

interface TabMetrics {
  left: number;
  width: number;
}

const PILL_STIFFNESS = 460;
const PILL_DAMP = 2 * Math.sqrt(PILL_STIFFNESS) * 0.8;
const SHELL_STIFFNESS = 380;
const SHELL_DAMP = 2 * Math.sqrt(SHELL_STIFFNESS) * 0.82;
const PRESS_STIFFNESS = 520;
const PRESS_DAMP = 2 * Math.sqrt(PRESS_STIFFNESS) * 0.86;

const GHOST_TRANSITION =
  "opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)";

export function SpringTabPill<T extends string = string>({
  items,
  value: controlledValue,
  defaultValue,
  onChange,
  ariaLabel = "Tabs",
  className = "",
}: SpringTabPillProps<T>) {
  const groupId = useId();
  const [internalValue, setInternalValue] = useState<T>(
    () => defaultValue ?? items[0]?.id
  );
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === currentValue)
  );

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);
  const [measured, setMeasured] = useState(false);

  const shellElRef = useRef<HTMLDivElement | null>(null);
  const trackElRef = useRef<HTMLDivElement | null>(null);
  const ghostElRef = useRef<HTMLDivElement | null>(null);
  const clipElRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const metricsRef = useRef<{ tabs: TabMetrics[]; trackWidth: number }>({
    tabs: [],
    trackWidth: 0,
  });
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const hoveredIndexRef = useRef<number | null>(null);
  hoveredIndexRef.current = hoveredIndex;
  const ghostEngagedRef = useRef(false);

  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({
    ready: false,
    x: 0,
    xVel: 0,
    targetX: 0,
    w: 0,
    wVel: 0,
    targetW: 0,
    shellX: 0,
    shellVel: 0,
    press: 0,
    pressVel: 0,
    targetPress: 0,
  });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyVisuals = useCallback(
    (x: number, w: number, xVel: number, shellX: number, press: number) => {
      const trackW = metricsRef.current.trackWidth;
      if (trackW > 0 && clipElRef.current) {
        const reduced = isReducedMotion();
        const stretch = reduced ? 0 : Math.min(15, Math.abs(xVel) * 0.0085);
        const leftExpand = xVel >= 0 ? stretch * 0.6 : stretch * 0.4;
        const rightExpand = xVel >= 0 ? stretch * 0.4 : stretch * 0.6;

        const pressX = reduced ? 0 : Math.max(0, press) * 2;
        const pressY = reduced ? 0 : Math.max(0, press) * 1.5;

        const lx = Math.max(0, Math.min(trackW - 1, x - leftExpand + pressX));
        const rx = Math.max(lx + 1, Math.min(trackW, x + w + rightExpand - pressX));
        const rightInset = trackW - rx;

        clipElRef.current.style.clipPath = \`inset(\${pressY.toFixed(2)}px \${rightInset.toFixed(2)}px \${pressY.toFixed(2)}px \${lx.toFixed(2)}px round 999px)\`;
      }
      if (shellElRef.current) {
        shellElRef.current.style.transform = \`translate3d(\${shellX.toFixed(2)}px, 0, 0)\`;
      }
    },
    []
  );

  const syncGhost = useCallback((index: number | null) => {
    const el = ghostElRef.current;
    if (!el) return;
    const reduced = isReducedMotion();

    if (index === null) {
      ghostEngagedRef.current = false;
      el.style.transition = reduced ? "none" : GHOST_TRANSITION;
      el.style.opacity = "0";
      return;
    }

    const m = metricsRef.current.tabs[index];
    if (!m) return;
    const isActive = index === activeIndexRef.current;

    if (!ghostEngagedRef.current) {
      el.style.transition = "none";
      el.style.transform = \`translate3d(\${m.left}px, 0, 0)\`;
      el.style.width = \`\${m.width}px\`;
      void el.offsetWidth;
      ghostEngagedRef.current = true;
    } else {
      el.style.transition = reduced ? "none" : GHOST_TRANSITION;
      el.style.transform = \`translate3d(\${m.left}px, 0, 0)\`;
      el.style.width = \`\${m.width}px\`;
    }

    el.style.transition = reduced ? "none" : GHOST_TRANSITION;
    el.style.opacity = isActive ? "0" : "1";
  }, []);

  const measureTabs = useCallback(
    (snap = false) => {
      const track = trackElRef.current;
      if (!track) return;
      const tabs: TabMetrics[] = items.map((_, i) => {
        const el = tabRefs.current[i];
        return el ? { left: el.offsetLeft, width: el.offsetWidth } : { left: 0, width: 0 };
      });
      const trackWidth = track.offsetWidth;
      if (trackWidth <= 0 || tabs.some((m) => m.width <= 0)) return;

      metricsRef.current = { tabs, trackWidth };
      const target = tabs[activeIndexRef.current] ?? tabs[0];
      const p = phys.current;

      if (!p.ready || snap || isReducedMotion()) {
        p.ready = true;
        p.x = p.targetX = target.left;
        p.w = p.targetW = target.width;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
        setMeasured(true);
      } else {
        p.targetX = target.left;
        p.targetW = target.width;
        wakeRef.current();
      }
    },
    [items, applyVisuals]
  );

  useLayoutEffect(() => {
    measureTabs(true);
    const track = trackElRef.current;
    if (!track) return;

    const ro = new ResizeObserver(() => measureTabs(true));
    ro.observe(track);
    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measureTabs(true);
      });
    }
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [measureTabs]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      if (!p.ready) return;

      if (isReducedMotion()) {
        p.x = p.targetX;
        p.w = p.targetW;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
        lastTs = 0;
        return;
      }

      p.xVel += ((p.targetX - p.x) * PILL_STIFFNESS - p.xVel * PILL_DAMP) * dt;
      p.x += p.xVel * dt;

      p.wVel += ((p.targetW - p.w) * PILL_STIFFNESS - p.wVel * PILL_DAMP) * dt;
      p.w += p.wVel * dt;

      p.shellVel += (-p.shellX * SHELL_STIFFNESS - p.shellVel * SHELL_DAMP) * dt;
      p.shellX += p.shellVel * dt;

      p.pressVel += ((p.targetPress - p.press) * PRESS_STIFFNESS - p.pressVel * PRESS_DAMP) * dt;
      p.press += p.pressVel * dt;

      const xDone = Math.abs(p.targetX - p.x) < 0.05 && Math.abs(p.xVel) < 0.2;
      const wDone = Math.abs(p.targetW - p.w) < 0.05 && Math.abs(p.wVel) < 0.2;
      const sDone = Math.abs(p.shellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const pDone = Math.abs(p.targetPress - p.press) < 0.004 && Math.abs(p.pressVel) < 0.02;

      if (xDone) { p.x = p.targetX; p.xVel = 0; }
      if (wDone) { p.w = p.targetW; p.wVel = 0; }
      if (sDone) { p.shellX = 0; p.shellVel = 0; }
      if (pDone) { p.press = p.targetPress; p.pressVel = 0; }

      applyVisuals(p.x, p.w, p.xVel, p.shellX, p.press);

      if (!xDone || !wDone || !sDone || !pDone) {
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
  }, [applyVisuals]);

  // Trigger spring whenever activeIndex changes (supports both controlled and uncontrolled usage)
  useEffect(() => {
    if (ghostEngagedRef.current) syncGhost(hoveredIndexRef.current);

    const target = metricsRef.current.tabs[activeIndex];
    const p = phys.current;
    if (!target || !p.ready) return;
    if (target.left === p.targetX && target.width === p.targetW) return;

    if (isReducedMotion()) {
      p.x = p.targetX = target.left;
      p.w = p.targetW = target.width;
      p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
      applyVisuals(p.x, p.w, 0, 0, 0);
      return;
    }

    const dx = target.left - p.x;
    p.targetX = target.left;
    p.targetW = target.width;
    p.targetPress = 0;
    p.shellVel += Math.sign(dx) * Math.min(30, Math.abs(dx) * 0.19);
    wakeRef.current();
  }, [activeIndex, applyVisuals, syncGhost]);

  const setPressTarget = useCallback((pressed: boolean) => {
    phys.current.targetPress = pressed ? 1 : 0;
    if (!isReducedMotion()) wakeRef.current();
  }, []);

  const selectIndex = useCallback(
    (nextIndex: number, focusTab = false) => {
      const clamped = Math.max(0, Math.min(items.length - 1, nextIndex));
      if (focusTab) tabRefs.current[clamped]?.focus();
      const nextItem = items[clamped];
      if (!nextItem || nextItem.id === currentValue) return;
      if (controlledValue === undefined) setInternalValue(nextItem.id);
      onChange?.(nextItem.id);
    },
    [items, currentValue, controlledValue, onChange]
  );

  const activePressed = pressedIndex === activeIndex;

  return (
    <div
      ref={shellElRef}
      role="radiogroup"
      aria-label={ariaLabel}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        setHoveredIndex(null);
        setPressedIndex(null);
        setPressTarget(false);
        syncGhost(null);
      }}
      className={\`relative inline-flex max-w-full items-center rounded-full bg-[#0C0C0C] p-[4px] select-none \${className}\`}
    >
      <div ref={trackElRef} className="relative flex items-center">
        {/* In-Place Fade / Glide Ghost Hover Capsule */}
        <div
          ref={ghostElRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/[0.045] opacity-0"
        />

        {/* Interactive Tab Buttons */}
        <div className="relative z-10 flex items-center">
          {items.map((tab, index) => {
            const isSelected = index === activeIndex;
            const isHovered = index === hoveredIndex;
            const isPressed = index === pressedIndex;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={\`\${groupId}-option-\${tab.id}\`}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onPointerEnter={(e) => {
                  if (e.pointerType === "touch") return;
                  setHoveredIndex(index);
                  syncGhost(index);
                }}
                onPointerDown={() => {
                  setPressedIndex(index);
                  if (index === activeIndexRef.current) setPressTarget(true);
                }}
                onPointerUp={() => {
                  setPressedIndex(null);
                  setPressTarget(false);
                }}
                onPointerCancel={() => {
                  setPressedIndex(null);
                  setPressTarget(false);
                }}
                onClick={() => {
                  setPressedIndex(null);
                  setPressTarget(false);
                  selectIndex(index);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                    e.preventDefault();
                    selectIndex((activeIndex + 1) % items.length, true);
                  } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                    e.preventDefault();
                    selectIndex((activeIndex - 1 + items.length) % items.length, true);
                  } else if (e.key === "Home") {
                    e.preventDefault();
                    selectIndex(0, true);
                  } else if (e.key === "End") {
                    e.preventDefault();
                    selectIndex(items.length - 1, true);
                  }
                }}
                className={\`relative inline-flex h-[38px] cursor-pointer items-center justify-center rounded-full px-[15px] text-[13.5px] font-medium leading-none tracking-[-0.015em] whitespace-nowrap transition-[color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 \${
                  isPressed ? "scale-[0.97]" : ""
                } \${
                  !measured && isSelected
                    ? "bg-[#282828] text-[#FAFAFA]"
                    : isHovered
                      ? "text-white/[0.78]"
                      : "text-white/[0.52]"
                }\`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Opaque Borderless Active Capsule + Luminous Ink (Velocity Stretch & Press Squeeze) */}
        <div
          ref={clipElRef}
          aria-hidden="true"
          className={\`pointer-events-none absolute inset-0 z-20 flex items-center transition-[background-color,opacity] duration-150 \${
            measured ? "opacity-100" : "opacity-0"
          }\`}
          style={{ backgroundColor: activePressed ? "#303030" : "#282828" }}
        >
          {items.map((tab, index) => (
            <span
              key={tab.id}
              className={\`inline-flex h-[38px] items-center justify-center rounded-full px-[15px] text-[13.5px] font-medium leading-none tracking-[-0.015em] whitespace-nowrap text-[#FAFAFA] transition-transform duration-150 \${
                pressedIndex === index ? "scale-[0.97]" : ""
              }\`}
            >
              {tab.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// Example usage:
export function SpringTabPillDemo() {
  const [tab, setTab] = useState<"all" | "design" | "motion" | "code">("all");
  return (
    <SpringTabPill
      value={tab}
      onChange={setTab}
      items={[
        { id: "all", label: "All" },
        { id: "design", label: "Design" },
        { id: "motion", label: "Motion" },
        { id: "code", label: "Code" },
      ]}
    />
  );
}`,
};
