import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Magnetic Split Pane layout (Cursor / Linear / AI Canvas workbench feel) featuring two cleanly separated rounded-[14px] panes flanking a 12px interactive splitter channel with a centered tactile pill handle: dragging resizes both panes fluidly with a gentle magnetic groove at 50% (widening the handle scaleY -> 1.34 in crisp #FAFAFA), while dragging past either edge threshold (< 21% or > 79% with hysteresis) snaps the narrow pane cleanly into a 30px clickable icon rail via a 2nd-order spring — clicking the collapsed rail or dragging back springs it smoothly open again. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing dual-pane editor/preview or sidebar/inspector layout, and persisted panel size state) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to accept custom leftPane/rightPane React children or build around a specific existing view, and (b) whether to persist split ratio and collapsed state in localStorage. Wait for my go-ahead.

1. Pure-Flat Dual Panes, Center Handle & Collapsed 30px Icon Rails (zero borders or drop shadows)
- Outer flex container (w-[274px] max-w-full, h-[168px], measured live via ResizeObserver):
  - Left pane (rounded-[14px] bg-[#1E1E1E]) and right pane (rounded-[14px] bg-[#1B1B1B]) compute widths imperatively from avail = containerW - 12: expanded content fades/scales smoothly out across 74px -> 44px while a full-height 30px clickable collapsed rail (bg-[#242424] hover #2D2D2D with PanelLeftOpen / PanelRightOpen icon) crossfades seamlessly in — zero crushed or clipped text.
  - Center 12px separator channel (cursor-col-resize, touch-none, role="separator") contains a 3×28px rounded-full handle pill (#424242 idle, #9E9E9E hover, #D4D4D4 dragging, #FAFAFA when magnetically locked at 50%).

2. Center Magnetic Detent, Edge-Collapse Hysteresis & Accessibility
- Single demand-driven rAF loop drives split ratio (k=380, c=28) and handle pill vertical stretch (scaleY: k=420, c=24; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative widths and opacity synchronously in useLayoutEffect with zero JSX inline style conflicts.
- Pointer gestures (pointer capture):
  - Center magnetic band (|rawRatio - 0.5| <= 0.044): pulls targetRatio to 0.50 with 0.14x tactile micro-give and pops handle scaleY to 1.34 with a velocity kick (+4.6).
  - Edge collapse hysteresis: crossing < 0.21 collapses left pane to 30px (re-opens when dragged past 0.265); crossing > 0.79 collapses right pane to 30px (re-opens under 0.735).
  - Double-clicking the handle resets cleanly to 50/50; clicking either collapsed 30px rail restores lastOpenRatio.
- Keyboard & a11y: role="separator" exposes aria-valuenow/min/max, ArrowLeft / ArrowRight nudge or collapse panes, Enter/Home centers at 50%, sr-only role="status" aria-live="polite" announces state changes, and prefers-reduced-motion snaps cleanly.

3. Check
- Dragging the center handle resizes smoothly with a palpable magnetic catch at 50%; dragging past either edge snaps the narrow pane cleanly into a 30px icon rail with zero text crushing; clicking the collapsed rail or double-clicking the handle springs smoothly back to open.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PanelLeftOpen, PanelRightOpen } from "lucide-react";

export interface MagneticSplitPaneProps {
  defaultRatio?: number;
  leftPane?: React.ReactNode;
  rightPane?: React.ReactNode;
  onRatioChange?: (ratio: number, collapsed: "none" | "left" | "right") => void;
  className?: string;
}

type CollapsedSide = "none" | "left" | "right";

const DEFAULT_CONTAINER_W = 274;
const HANDLE_W = 12;
const COLLAPSED_W = 30;
const CENTER_MAGNET_BAND = 0.044;
const EDGE_SNAP_IN = 0.21;
const EDGE_SNAP_OUT = 0.265;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

export function MagneticSplitPane({
  defaultRatio = 0.5,
  leftPane,
  rightPane,
  onRatioChange,
  className = "",
}: MagneticSplitPaneProps) {
  const initialRatio = clamp(defaultRatio, 0.25, 0.75);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftPaneRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);
  const leftContentRef = useRef<HTMLDivElement | null>(null);
  const leftRailRef = useRef<HTMLButtonElement | null>(null);
  const rightContentRef = useRef<HTMLDivElement | null>(null);
  const rightRailRef = useRef<HTMLButtonElement | null>(null);
  const handlePillRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [collapsed, setCollapsed] = useState<CollapsedSide>("none");
  const [centerLocked, setCenterLocked] = useState(Math.abs(initialRatio - 0.5) < 0.015);
  const [isDragging, setIsDragging] = useState(false);
  const [ratioPct, setRatioPct] = useState(Math.round(initialRatio * 100));
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const collapsedRef = useRef<CollapsedSide>(collapsed);
  const lastOpenRatioRef = useRef(initialRatio);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    containerLeft: 0,
    containerW: DEFAULT_CONTAINER_W,
  });

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    containerW: DEFAULT_CONTAINER_W,
    ratio: initialRatio,
    ratioVel: 0,
    targetRatio: initialRatio,
    handleScaleY: 1,
    handleScaleYVel: 0,
    targetHandleScaleY: 1,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    collapsedRef.current = collapsed;
  }, [collapsed]);

  const getMinCollapsedRatio = useCallback((w: number) => {
    const avail = Math.max(120, w - HANDLE_W);
    return clamp(COLLAPSED_W / avail, 0.08, 0.2);
  }, []);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const avail = Math.max(120, a.containerW - HANDLE_W);
    const minRatio = getMinCollapsedRatio(a.containerW);
    const clampedRatio = clamp(a.ratio, minRatio, 1 - minRatio);

    const leftW = clampedRatio * avail;
    const rightW = avail - leftW;

    if (leftPaneRef.current) {
      leftPaneRef.current.style.width = \`\${leftW.toFixed(2)}px\`;
    }
    if (rightPaneRef.current) {
      rightPaneRef.current.style.width = \`\${rightW.toFixed(2)}px\`;
    }

    const leftOpenProg = clamp((leftW - 44) / 30, 0, 1);
    if (leftContentRef.current) {
      leftContentRef.current.style.opacity = leftOpenProg.toFixed(3);
      leftContentRef.current.style.transform = \`scale(\${(0.95 + leftOpenProg * 0.05).toFixed(3)})\`;
    }
    if (leftRailRef.current) {
      leftRailRef.current.style.opacity = (1 - leftOpenProg).toFixed(3);
    }

    const rightOpenProg = clamp((rightW - 44) / 30, 0, 1);
    if (rightContentRef.current) {
      rightContentRef.current.style.opacity = rightOpenProg.toFixed(3);
      rightContentRef.current.style.transform = \`scale(\${(0.95 + rightOpenProg * 0.05).toFixed(3)})\`;
    }
    if (rightRailRef.current) {
      rightRailRef.current.style.opacity = (1 - rightOpenProg).toFixed(3);
    }

    if (handlePillRef.current) {
      handlePillRef.current.style.transform = \`scaleY(\${a.handleScaleY.toFixed(3)})\`;
    }
  }, [getMinCollapsedRatio]);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
      a.lastTime = now;

      if (reducedRef.current) {
        a.ratio = a.targetRatio;
        a.ratioVel = 0;
        a.handleScaleY = a.targetHandleScaleY;
        a.handleScaleYVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      const nr = stepSpring(a.ratio, a.ratioVel, a.targetRatio, 380, 28, dt);
      a.ratio = nr[0];
      a.ratioVel = nr[1];

      const nh = stepSpring(a.handleScaleY, a.handleScaleYVel, a.targetHandleScaleY, 420, 24, dt);
      a.handleScaleY = nh[0];
      a.handleScaleYVel = nh[1];

      paintAll();

      const settled =
        Math.abs(a.ratio - a.targetRatio) < 0.0008 &&
        Math.abs(a.ratioVel) < 0.005 &&
        Math.abs(a.handleScaleY - a.targetHandleScaleY) < 0.004 &&
        Math.abs(a.handleScaleYVel) < 0.03;

      if (settled) {
        a.ratio = a.targetRatio;
        a.ratioVel = 0;
        a.handleScaleY = a.targetHandleScaleY;
        a.handleScaleYVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (el) {
      animRef.current.containerW = el.clientWidth || DEFAULT_CONTAINER_W;
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && Math.abs(w - animRef.current.containerW) > 0.5) {
        animRef.current.containerW = w;
        const minR = getMinCollapsedRatio(w);
        if (collapsedRef.current === "left") animRef.current.targetRatio = minR;
        else if (collapsedRef.current === "right") animRef.current.targetRatio = 1 - minR;
        paintAll();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [getMinCollapsedRatio, paintAll]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const setTargetState = useCallback(
    (
      nextRatio: number,
      nextCollapsed: CollapsedSide,
      options?: { announce?: boolean; snapPulse?: boolean }
    ) => {
      const a = animRef.current;
      const minR = getMinCollapsedRatio(a.containerW);
      const resolvedRatio =
        nextCollapsed === "left"
          ? minR
          : nextCollapsed === "right"
            ? 1 - minR
            : clamp(nextRatio, 0.25, 0.75);

      if (nextCollapsed === "none") {
        lastOpenRatioRef.current = resolvedRatio;
      }

      const isCenter = nextCollapsed === "none" && Math.abs(resolvedRatio - 0.5) < 0.015;
      a.targetRatio = resolvedRatio;
      a.targetHandleScaleY = isCenter && dragRef.current.active ? 1.32 : dragRef.current.active ? 1.15 : 1;
      if (options?.snapPulse) a.handleScaleYVel = 4.2;

      collapsedRef.current = nextCollapsed;
      setCollapsed(nextCollapsed);
      setCenterLocked(isCenter);
      setRatioPct(Math.round(resolvedRatio * 100));
      onRatioChange?.(resolvedRatio, nextCollapsed);

      if (options?.announce) {
        if (nextCollapsed === "left") setLiveStatus("Editor collapsed");
        else if (nextCollapsed === "right") setLiveStatus("Preview collapsed");
        else if (isCenter) setLiveStatus("Split centered at 50%");
        else setLiveStatus(\`Split set to \${Math.round(resolvedRatio * 100)}%\`);
      }

      kickLoop();
    },
    [getMinCollapsedRatio, kickLoop, onRatioChange]
  );

  const handleDividerPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }

      const rect = containerRef.current?.getBoundingClientRect();
      const width = rect?.width || DEFAULT_CONTAINER_W;
      animRef.current.containerW = width;
      animRef.current.targetHandleScaleY = 1.18;

      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        containerLeft: rect?.left ?? 0,
        containerW: width,
      };
      setIsDragging(true);
      kickLoop();
    },
    [kickLoop]
  );

  const handleDividerPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      const avail = Math.max(120, d.containerW - HANDLE_W);
      const rawRatio = clamp((e.clientX - d.containerLeft - HANDLE_W * 0.5) / avail, 0, 1);
      const curCollapsed = collapsedRef.current;

      if (curCollapsed === "left") {
        if (rawRatio > EDGE_SNAP_OUT) setTargetState(rawRatio, "none", { snapPulse: true });
        return;
      }
      if (curCollapsed === "right") {
        if (rawRatio < 1 - EDGE_SNAP_OUT) setTargetState(rawRatio, "none", { snapPulse: true });
        return;
      }

      if (rawRatio < EDGE_SNAP_IN) {
        setTargetState(rawRatio, "left", { snapPulse: true });
        return;
      }
      if (rawRatio > 1 - EDGE_SNAP_IN) {
        setTargetState(rawRatio, "right", { snapPulse: true });
        return;
      }

      if (Math.abs(rawRatio - 0.5) <= CENTER_MAGNET_BAND) {
        const microGive = (rawRatio - 0.5) * 0.14;
        const wasLocked = Math.abs(animRef.current.targetRatio - 0.5) < 0.01;
        animRef.current.targetRatio = 0.5 + microGive;
        animRef.current.targetHandleScaleY = 1.34;
        if (!wasLocked) animRef.current.handleScaleYVel = 4.6;
        setCenterLocked(true);
        setRatioPct(50);
        kickLoop();
        return;
      }

      const bounded = clamp(rawRatio, 0.25, 0.75);
      lastOpenRatioRef.current = bounded;
      animRef.current.targetRatio = bounded;
      animRef.current.targetHandleScaleY = 1.15;
      setCenterLocked(false);
      setRatioPct(Math.round(bounded * 100));
      kickLoop();
    },
    [kickLoop, setTargetState]
  );

  const endDividerDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      d.active = false;
      d.pointerId = -1;
      setIsDragging(false);

      const a = animRef.current;
      a.targetHandleScaleY = 1;
      if (collapsedRef.current === "none" && Math.abs(a.targetRatio - 0.5) < 0.015) {
        setTargetState(0.5, "none", { announce: true });
      } else {
        setTargetState(a.targetRatio, collapsedRef.current, { announce: true });
      }
    },
    [setTargetState]
  );

  return (
    <div
      ref={containerRef}
      className={\`relative flex h-[168px] w-[274px] max-w-full items-stretch select-none \${className}\`}
    >
      <div
        ref={leftPaneRef}
        className="relative h-full w-[131px] shrink-0 overflow-hidden rounded-[14px] bg-[#1E1E1E]"
      >
        <div
          ref={leftContentRef}
          aria-hidden={collapsed === "left"}
          className="flex h-full w-full flex-col p-[12px] will-change-transform"
        >
          {leftPane ?? (
            <>
              <div className="flex items-center gap-[6px]">
                <span className="h-[5.5px] w-[5.5px] shrink-0 rounded-full bg-[#60A5FA]" />
                <span className="truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#E8E8E8]">
                  Editor
                </span>
              </div>
              <div className="mt-[14px] flex flex-col gap-[8px]">
                <div className="h-[6px] w-[72%] rounded-full bg-[#323232]" />
                <div className="h-[6px] w-[92%] rounded-full bg-[#2B2B2B]" />
                <div className="ml-[10px] h-[6px] w-[62%] rounded-full bg-[#3A3A3A]" />
                <div className="ml-[10px] h-[6px] w-[78%] rounded-full bg-[#2B2B2B]" />
                <div className="h-[6px] w-[48%] rounded-full bg-[#323232]" />
              </div>
              <div className="mt-auto flex items-center gap-[6px]">
                <span className="h-[16px] w-[42px] rounded-full bg-[#2A2A2A]" />
                <span className="h-[16px] w-[28px] rounded-full bg-[#252525]" />
              </div>
            </>
          )}
        </div>

        <button
          ref={leftRailRef}
          type="button"
          disabled={collapsed !== "left"}
          tabIndex={collapsed === "left" ? 0 : -1}
          aria-hidden={collapsed !== "left" || undefined}
          aria-label="Expand left pane"
          onClick={() =>
            setTargetState(lastOpenRatioRef.current || 0.5, "none", {
              announce: true,
              snapPulse: true,
            })
          }
          className={\`absolute inset-0 flex items-center justify-center rounded-[14px] bg-[#242424] text-[#B8B8B8] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 \${
            collapsed === "left"
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2D2D2D] [@media(hover:hover)]:hover:text-[#FAFAFA]"
              : "pointer-events-none"
          }\`}
        >
          <PanelLeftOpen className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize split panes. Drag horizontally, double-click to center, or use Left and Right arrows."
        aria-valuenow={ratioPct}
        aria-valuemin={10}
        aria-valuemax={90}
        tabIndex={0}
        onPointerDown={handleDividerPointerDown}
        onPointerMove={handleDividerPointerMove}
        onPointerUp={endDividerDrag}
        onPointerCancel={endDividerDrag}
        onDoubleClick={() => setTargetState(0.5, "none", { announce: true, snapPulse: true })}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            const cur = animRef.current.targetRatio;
            if (collapsedRef.current === "right") setTargetState(0.5, "none", { announce: true });
            else if (cur <= 0.32) setTargetState(0.1, "left", { announce: true, snapPulse: true });
            else setTargetState(Math.abs(cur - 0.6) < 0.05 ? 0.5 : cur - 0.1, "none", { announce: true });
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            const cur = animRef.current.targetRatio;
            if (collapsedRef.current === "left") setTargetState(0.5, "none", { announce: true });
            else if (cur >= 0.68) setTargetState(0.9, "right", { announce: true, snapPulse: true });
            else setTargetState(Math.abs(cur - 0.4) < 0.05 ? 0.5 : cur + 0.1, "none", { announce: true });
          } else if (e.key === "Enter" || e.key === "Home") {
            e.preventDefault();
            setTargetState(0.5, "none", { announce: true, snapPulse: true });
          }
        }}
        className="group relative z-20 flex h-full w-[12px] shrink-0 cursor-col-resize touch-none items-center justify-center focus-visible:outline-none"
      >
        <span
          ref={handlePillRef}
          aria-hidden="true"
          className={\`block h-[28px] w-[3px] rounded-full transition-colors duration-150 will-change-transform group-focus-visible:bg-[#FAFAFA] \${
            isDragging && centerLocked
              ? "bg-[#FAFAFA]"
              : isDragging
                ? "bg-[#D4D4D4]"
                : "bg-[#424242] [@media(hover:hover)]:group-hover:bg-[#9E9E9E]"
          }\`}
        />
      </div>

      <div
        ref={rightPaneRef}
        className="relative h-full w-[131px] shrink-0 overflow-hidden rounded-[14px] bg-[#1B1B1B]"
      >
        <div
          ref={rightContentRef}
          aria-hidden={collapsed === "right"}
          className="flex h-full w-full flex-col p-[12px] will-change-transform"
        >
          {rightPane ?? (
            <>
              <div className="flex items-center gap-[6px]">
                <span className="h-[5.5px] w-[5.5px] shrink-0 rounded-full bg-[#34D399]" />
                <span className="truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#E8E8E8]">
                  Preview
                </span>
              </div>
              <div className="mt-[12px] flex flex-1 flex-col items-center justify-center rounded-[10px] bg-[#242424] p-[10px]">
                <div className="h-[22px] w-[22px] rounded-full bg-[#343434]" />
                <div className="mt-[9px] h-[5.5px] w-[72%] rounded-full bg-[#3B3B3B]" />
                <div className="mt-[5px] h-[5px] w-[48%] rounded-full bg-[#2E2E2E]" />
              </div>
            </>
          )}
        </div>

        <button
          ref={rightRailRef}
          type="button"
          disabled={collapsed !== "right"}
          tabIndex={collapsed === "right" ? 0 : -1}
          aria-hidden={collapsed !== "right" || undefined}
          aria-label="Expand right pane"
          onClick={() =>
            setTargetState(lastOpenRatioRef.current || 0.5, "none", {
              announce: true,
              snapPulse: true,
            })
          }
          className={\`absolute inset-0 flex items-center justify-center rounded-[14px] bg-[#242424] text-[#B8B8B8] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 \${
            collapsed === "right"
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2D2D2D] [@media(hover:hover)]:hover:text-[#FAFAFA]"
              : "pointer-events-none"
          }\`}
        >
          <PanelRightOpen className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
`,
};
