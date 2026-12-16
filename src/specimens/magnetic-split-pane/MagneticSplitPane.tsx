"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PanelLeftOpen, PanelRightOpen } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { capturePointer, clamp, releasePointer, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

type CollapsedSide = "none" | "left" | "right";

const DEFAULT_CONTAINER_W = 274;
const HANDLE_W = 12;
const COLLAPSED_W = 30;
const CENTER_MAGNET_BAND = 0.044;
const EDGE_SNAP_IN = 0.21;
const EDGE_SNAP_OUT = 0.265;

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
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftPaneRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);
  const leftContentRef = useRef<HTMLDivElement | null>(null);
  const leftRailRef = useRef<HTMLButtonElement | null>(null);
  const rightContentRef = useRef<HTMLDivElement | null>(null);
  const rightRailRef = useRef<HTMLButtonElement | null>(null);
  const handlePillRef = useRef<HTMLSpanElement | null>(null);

  const [collapsed, setCollapsed] = useState<CollapsedSide>("none");
  const [centerLocked, setCenterLocked] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [ratioPct, setRatioPct] = useState(50);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const collapsedRef = useRef<CollapsedSide>(collapsed);
  const prevInteractiveRef = useRef(interactive);
  const lastOpenRatioRef = useRef(0.5);

  const demoRef = useRef({
    timerId: null as number | null,
    step: 0,
  });

  // Pointer drag tracking
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    containerLeft: 0,
    containerW: DEFAULT_CONTAINER_W,
  });

  // Imperative 60fps spring physics state
  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    containerW: DEFAULT_CONTAINER_W,
    ratio: 0.5,
    ratioVel: 0,
    targetRatio: 0.5,
    handleScaleY: 1,
    handleScaleYVel: 0,
    targetHandleScaleY: 1,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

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
      leftPaneRef.current.style.width = `${leftW.toFixed(2)}px`;
    }
    if (rightPaneRef.current) {
      rightPaneRef.current.style.width = `${rightW.toFixed(2)}px`;
    }

    // Smooth crossfade between expanded pane content and collapsed 30px icon rail
    const leftOpenProg = clamp((leftW - 44) / 30, 0, 1);
    if (leftContentRef.current) {
      leftContentRef.current.style.opacity = leftOpenProg.toFixed(3);
      leftContentRef.current.style.transform = `scale(${(0.95 + leftOpenProg * 0.05).toFixed(3)})`;
    }
    if (leftRailRef.current) {
      leftRailRef.current.style.opacity = (1 - leftOpenProg).toFixed(3);
    }

    const rightOpenProg = clamp((rightW - 44) / 30, 0, 1);
    if (rightContentRef.current) {
      rightContentRef.current.style.opacity = rightOpenProg.toFixed(3);
      rightContentRef.current.style.transform = `scale(${(0.95 + rightOpenProg * 0.05).toFixed(3)})`;
    }
    if (rightRailRef.current) {
      rightRailRef.current.style.opacity = (1 - rightOpenProg).toFixed(3);
    }

    if (handlePillRef.current) {
      handlePillRef.current.style.transform = `scaleY(${a.handleScaleY.toFixed(3)})`;
    }
  }, [getMinCollapsedRatio]);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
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

      const nh = stepSpring(
        a.handleScaleY,
        a.handleScaleYVel,
        a.targetHandleScaleY,
        420,
        24,
        dt
      );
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

  // Measure real container width synchronously and keep responsive via ResizeObserver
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
    const d = demoRef.current;
    return () => {
      if (d.timerId !== null) {
        window.clearTimeout(d.timerId);
        d.timerId = null;
      }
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
      if (options?.snapPulse) {
        a.handleScaleYVel = 4.2;
      }

      collapsedRef.current = nextCollapsed;
      setCollapsed(nextCollapsed);
      setCenterLocked(isCenter);
      setRatioPct(Math.round(resolvedRatio * 100));

      if (options?.announce) {
        if (nextCollapsed === "left") setLiveStatus("Editor collapsed");
        else if (nextCollapsed === "right") setLiveStatus("Preview collapsed");
        else if (isCenter) setLiveStatus("Split centered at 50%");
        else setLiveStatus(`Split set to ${Math.round(resolvedRatio * 100)}%`);
      }

      kickLoop();
    },
    [getMinCollapsedRatio, kickLoop]
  );

  // Clean up drags & reset state when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      dragRef.current.active = false;
      setIsDragging(false);
      setLiveStatus("");
      setTargetState(0.5, "none", { announce: false });
    }
  }, [interactive, setTargetState]);

  // Autonomous showcase: 50/50 -> collapse right -> snap 50/50 -> collapse left -> snap 50/50
  useEffect(() => {
    const demo = demoRef.current;
    if (!runAutoDemo) {
      if (demo.timerId !== null) {
        window.clearTimeout(demo.timerId);
        demo.timerId = null;
      }
      if (!userTookControl) {
        setTargetState(0.5, "none", { announce: false });
      }
      return;
    }

    let active = true;
    const sequence: ReadonlyArray<{ ratio: number; collapsed: CollapsedSide; waitMs: number }> = [
      { ratio: 0.9, collapsed: "right", waitMs: 1250 },
      { ratio: 0.5, collapsed: "none", waitMs: 950 },
      { ratio: 0.1, collapsed: "left", waitMs: 1250 },
      { ratio: 0.5, collapsed: "none", waitMs: 1050 },
    ];

    const runNext = (delayMs: number) => {
      demo.timerId = window.setTimeout(() => {
        demo.timerId = null;
        if (!active) return;
        if (document.hidden) {
          runNext(900);
          return;
        }
        const entry = sequence[demo.step % sequence.length];
        demo.step += 1;
        setTargetState(entry.ratio, entry.collapsed, {
          announce: false,
          snapPulse: true,
        });
        runNext(entry.waitMs);
      }, delayMs);
    };

    runNext(800);

    return () => {
      active = false;
      if (demo.timerId !== null) {
        window.clearTimeout(demo.timerId);
        demo.timerId = null;
      }
    };
  }, [runAutoDemo, userTookControl, setTargetState]);

  // Pointer drag handlers on the center splitter handle
  const handleDividerPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactiveRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.stopPropagation();
      stopAutoDemo();
      capturePointer(e.currentTarget, e.pointerId);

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
    [stopAutoDemo, kickLoop]
  );

  const handleDividerPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      const avail = Math.max(120, d.containerW - HANDLE_W);
      const rawRatio = clamp((e.clientX - d.containerLeft - HANDLE_W * 0.5) / avail, 0, 1);
      const curCollapsed = collapsedRef.current;

      // Hysteresis edge collapse detection (left & right)
      if (curCollapsed === "left") {
        if (rawRatio > EDGE_SNAP_OUT) {
          setTargetState(rawRatio, "none", { snapPulse: true });
        }
        return;
      }
      if (curCollapsed === "right") {
        if (rawRatio < 1 - EDGE_SNAP_OUT) {
          setTargetState(rawRatio, "none", { snapPulse: true });
        }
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

      // Center 50% magnetic detent with subtle tactile give
      if (Math.abs(rawRatio - 0.5) <= CENTER_MAGNET_BAND) {
        const microGive = (rawRatio - 0.5) * 0.14;
        const wasLocked = Math.abs(animRef.current.targetRatio - 0.5) < 0.01;
        animRef.current.targetRatio = 0.5 + microGive;
        animRef.current.targetHandleScaleY = 1.34;
        if (!wasLocked) {
          animRef.current.handleScaleYVel = 4.6;
        }
        setCenterLocked(true);
        setRatioPct(50);
        kickLoop();
        return;
      }

      // Free fluid resize between collapse thresholds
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

      releasePointer(e.currentTarget, e.pointerId);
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
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        ref={containerRef}
        className="relative flex h-[168px] w-[274px] max-w-full items-stretch"
      >
        {/* Left Pane: Editor */}
        <div
          ref={leftPaneRef}
          className="relative h-full w-[131px] shrink-0 overflow-hidden rounded-[14px] bg-[#1E1E1E]"
        >
          {/* Expanded Editor Content */}
          <div
            ref={leftContentRef}
            aria-hidden={collapsed === "left"}
            className="flex h-full w-full flex-col p-[12px] will-change-transform"
          >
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
          </div>

          {/* Collapsed Left Rail (clickable to spring back open) */}
          <button
            ref={leftRailRef}
            type="button"
            disabled={!interactive || collapsed !== "left"}
            tabIndex={interactive && collapsed === "left" ? 0 : -1}
            aria-hidden={collapsed !== "left" || undefined}
            aria-label="Expand editor pane"
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              stopAutoDemo();
              setTargetState(lastOpenRatioRef.current || 0.5, "none", {
                announce: true,
                snapPulse: true,
              });
            }}
            className={`absolute inset-0 flex items-center justify-center rounded-[14px] bg-[#242424] text-[#B8B8B8] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 ${
              interactive && collapsed === "left"
                ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2D2D2D] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                : "pointer-events-none"
            }`}
          >
            <PanelLeftOpen className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Center Magnetic Splitter Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize split panes. Drag horizontally, double-click to center, or use Left and Right arrows."
          aria-valuenow={ratioPct}
          aria-valuemin={10}
          aria-valuemax={90}
          tabIndex={interactive ? 0 : -1}
          onPointerDown={handleDividerPointerDown}
          onPointerMove={handleDividerPointerMove}
          onPointerUp={endDividerDrag}
          onPointerCancel={endDividerDrag}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!interactive) return;
            stopAutoDemo();
            setTargetState(0.5, "none", { announce: true, snapPulse: true });
          }}
          onKeyDown={(e) => {
            if (!interactive) return;
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              stopAutoDemo();
              const cur = animRef.current.targetRatio;
              if (collapsedRef.current === "right") {
                setTargetState(0.5, "none", { announce: true });
              } else if (cur <= 0.32) {
                setTargetState(0.1, "left", { announce: true, snapPulse: true });
              } else {
                setTargetState(Math.abs(cur - 0.6) < 0.05 ? 0.5 : cur - 0.1, "none", {
                  announce: true,
                });
              }
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              stopAutoDemo();
              const cur = animRef.current.targetRatio;
              if (collapsedRef.current === "left") {
                setTargetState(0.5, "none", { announce: true });
              } else if (cur >= 0.68) {
                setTargetState(0.9, "right", { announce: true, snapPulse: true });
              } else {
                setTargetState(Math.abs(cur - 0.4) < 0.05 ? 0.5 : cur + 0.1, "none", {
                  announce: true,
                });
              }
            } else if (e.key === "Enter" || e.key === "Home") {
              e.preventDefault();
              stopAutoDemo();
              setTargetState(0.5, "none", { announce: true, snapPulse: true });
            }
          }}
          className={`group relative z-20 flex h-full w-[12px] shrink-0 items-center justify-center focus-visible:outline-none ${
            interactive ? "cursor-col-resize touch-none" : "pointer-events-none"
          }`}
        >
          <span
            ref={handlePillRef}
            aria-hidden="true"
            className={`block h-[28px] w-[3px] rounded-full transition-colors duration-150 will-change-transform group-focus-visible:bg-[#FAFAFA] ${
              isDragging && centerLocked
                ? "bg-[#FAFAFA]"
                : isDragging
                  ? "bg-[#D4D4D4]"
                  : "bg-[#424242] [@media(hover:hover)]:group-hover:bg-[#9E9E9E]"
            }`}
          />
        </div>

        {/* Right Pane: Preview */}
        <div
          ref={rightPaneRef}
          className="relative h-full w-[131px] shrink-0 overflow-hidden rounded-[14px] bg-[#1B1B1B]"
        >
          {/* Expanded Preview Content */}
          <div
            ref={rightContentRef}
            aria-hidden={collapsed === "right"}
            className="flex h-full w-full flex-col p-[12px] will-change-transform"
          >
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
          </div>

          {/* Collapsed Right Rail (clickable to spring back open) */}
          <button
            ref={rightRailRef}
            type="button"
            disabled={!interactive || collapsed !== "right"}
            tabIndex={interactive && collapsed === "right" ? 0 : -1}
            aria-hidden={collapsed !== "right" || undefined}
            aria-label="Expand preview pane"
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              stopAutoDemo();
              setTargetState(lastOpenRatioRef.current || 0.5, "none", {
                announce: true,
                snapPulse: true,
              });
            }}
            className={`absolute inset-0 flex items-center justify-center rounded-[14px] bg-[#242424] text-[#B8B8B8] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 ${
              interactive && collapsed === "right"
                ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2D2D2D] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                : "pointer-events-none"
            }`}
          >
            <PanelRightOpen className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </div>
    </div>
  );
}
