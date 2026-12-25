"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { PanelLeftOpen, PanelRightOpen } from "lucide-react";

export type SplitPaneCollapsedSide = "none" | "left" | "right";

export interface MagneticSplitPaneHandle {
  setSplit: (ratio: number, collapsed: SplitPaneCollapsedSide, snapPulse?: boolean) => void;
  reset: () => void;
}

export interface MagneticSplitPaneProps {
  defaultRatio?: number;
  leftPane?: React.ReactNode;
  rightPane?: React.ReactNode;
  onRatioChange?: (ratio: number, collapsed: SplitPaneCollapsedSide) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MagneticSplitPaneHandle>;
}

const DEFAULT_W = 274, HANDLE_W = 12, COLLAPSED_W = 30, CENTER_BAND = 0.044, EDGE_IN = 0.21, EDGE_OUT = 0.265;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const isReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const minRatioFor = (w: number) => clamp(COLLAPSED_W / Math.max(120, w - HANDLE_W), 0.08, 0.2);

function stepSpring(v: number, dv: number, t: number, k: number, c: number, dt: number): [number, number] {
  dv += ((t - v) * k - dv * c) * dt;
  return [v + dv * dt, dv];
}

const EDITOR_BARS = [
  "w-[72%] bg-[#D8D8D8] dark:bg-[#323232]", "w-[92%] bg-[#E2E2E2] dark:bg-[#2B2B2B]",
  "ml-[10px] w-[62%] bg-[#CECECE] dark:bg-[#3A3A3A]", "ml-[10px] w-[78%] bg-[#E2E2E2] dark:bg-[#2B2B2B]",
  "w-[48%] bg-[#D8D8D8] dark:bg-[#323232]",
] as const;

const RAIL_BASE = "absolute inset-0 flex items-center justify-center rounded-[14px] bg-[#EBEBEB] text-[#666666] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:bg-[#242424] dark:text-[#B8B8B8] dark:focus-visible:outline-white/75";
const RAIL_ACTIVE = "cursor-pointer [@media(hover:hover)]:hover:bg-[#E0E0E0] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#2D2D2D] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]";

export function MagneticSplitPane({
  defaultRatio = 0.5,
  leftPane,
  rightPane,
  onRatioChange,
  disabled = false,
  className = "h-[168px] w-[274px] max-w-full",
  ref,
}: MagneticSplitPaneProps) {
  const initialRatio = clamp(defaultRatio, 0.25, 0.75);
  const dom = useRef<{
    container: HTMLDivElement | null; leftPane: HTMLDivElement | null; rightPane: HTMLDivElement | null;
    leftContent: HTMLDivElement | null; leftRail: HTMLButtonElement | null;
    rightContent: HTMLDivElement | null; rightRail: HTMLButtonElement | null; pill: HTMLSpanElement | null;
  }>({ container: null, leftPane: null, rightPane: null, leftContent: null, leftRail: null, rightContent: null, rightRail: null, pill: null });

  const [collapsed, setCollapsed] = useState<SplitPaneCollapsedSide>("none");
  const [centerLocked, setCenterLocked] = useState(Math.abs(initialRatio - 0.5) < 0.015);
  const [isDragging, setIsDragging] = useState(false);
  const [ratioPct, setRatioPct] = useState(Math.round(initialRatio * 100));
  const [liveStatus, setLiveStatus] = useState("");

  const rt = useRef({
    collapsed: "none" as SplitPaneCollapsedSide, disabled, prevDisabled: disabled, onRatioChange, lastOpenRatio: initialRatio,
    drag: { active: false, pointerId: -1, containerLeft: 0, containerW: DEFAULT_W },
    rafId: 0, lastTime: 0, containerW: DEFAULT_W,
    ratio: initialRatio, ratioVel: 0, targetRatio: initialRatio,
    handleScaleY: 1, handleScaleYVel: 0, targetHandleScaleY: 1,
  });

  useEffect(() => {
    Object.assign(rt.current, { disabled, onRatioChange, collapsed });
  }, [disabled, onRatioChange, collapsed]);

  const paintAll = useCallback(() => {
    const a = rt.current, el = dom.current;
    const avail = Math.max(120, a.containerW - HANDLE_W), minR = minRatioFor(a.containerW);
    const leftW = clamp(a.ratio, minR, 1 - minR) * avail;
    const paintPane = (pane: HTMLDivElement | null, content: HTMLDivElement | null, rail: HTMLButtonElement | null, w: number) => {
      if (pane) pane.style.width = `${w.toFixed(2)}px`;
      const p = clamp((w - 44) / 30, 0, 1);
      if (content) { content.style.opacity = p.toFixed(3); content.style.transform = `scale(${(0.95 + p * 0.05).toFixed(3)})`; }
      if (rail) rail.style.opacity = (1 - p).toFixed(3);
    };
    paintPane(el.leftPane, el.leftContent, el.leftRail, leftW);
    paintPane(el.rightPane, el.rightContent, el.rightRail, avail - leftW);
    if (el.pill) el.pill.style.transform = `scaleY(${a.handleScaleY.toFixed(3)})`;
  }, []);

  const kickLoop = useCallback(() => {
    const a = rt.current;
    if (a.rafId) return;
    a.lastTime = 0;
    const tick = (now: number) => {
      const dt = a.lastTime ? Math.min(0.032, (now - a.lastTime) / 1000) : 0.016;
      a.lastTime = now;
      if (isReduced()) {
        a.ratio = a.targetRatio; a.ratioVel = 0; a.handleScaleY = a.targetHandleScaleY; a.handleScaleYVel = 0;
        paintAll(); a.rafId = 0; return;
      }
      [a.ratio, a.ratioVel] = stepSpring(a.ratio, a.ratioVel, a.targetRatio, 380, 28, dt);
      [a.handleScaleY, a.handleScaleYVel] = stepSpring(a.handleScaleY, a.handleScaleYVel, a.targetHandleScaleY, 420, 24, dt);
      paintAll();
      if (Math.abs(a.ratio - a.targetRatio) < 0.0008 && Math.abs(a.ratioVel) < 0.005 && Math.abs(a.handleScaleY - a.targetHandleScaleY) < 0.004 && Math.abs(a.handleScaleYVel) < 0.03) {
        a.ratio = a.targetRatio; a.ratioVel = 0; a.handleScaleY = a.targetHandleScaleY; a.handleScaleYVel = 0;
        paintAll(); a.rafId = 0; return;
      }
      a.rafId = window.requestAnimationFrame(tick);
    };
    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    if (dom.current.container && dom.current.container.clientWidth > 0) rt.current.containerW = dom.current.container.clientWidth;
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = dom.current.container;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0 && Math.abs(w - rt.current.containerW) > 0.5) {
        rt.current.containerW = w;
        const minR = minRatioFor(w);
        if (rt.current.collapsed === "left") rt.current.targetRatio = minR;
        else if (rt.current.collapsed === "right") rt.current.targetRatio = 1 - minR;
        paintAll();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [paintAll]);

  useEffect(() => {
    const a = rt.current;
    return () => { if (a.rafId) { window.cancelAnimationFrame(a.rafId); a.rafId = 0; } };
  }, []);

  const setTargetState = useCallback((nextRatio: number, nextCollapsed: SplitPaneCollapsedSide, opts?: { announce?: boolean; snapPulse?: boolean }) => {
    const a = rt.current, minR = minRatioFor(a.containerW);
    const resolved = nextCollapsed === "left" ? minR : nextCollapsed === "right" ? 1 - minR : clamp(nextRatio, 0.25, 0.75);
    if (nextCollapsed === "none") a.lastOpenRatio = resolved;
    const isCenter = nextCollapsed === "none" && Math.abs(resolved - 0.5) < 0.015;
    a.targetRatio = resolved;
    a.targetHandleScaleY = a.drag.active ? (isCenter ? 1.32 : 1.15) : 1;
    if (opts?.snapPulse) a.handleScaleYVel = 4.2;
    a.collapsed = nextCollapsed;
    setCollapsed(nextCollapsed); setCenterLocked(isCenter); setRatioPct(Math.round(resolved * 100));
    if (opts?.announce) {
      setLiveStatus(nextCollapsed === "left" ? "Editor collapsed" : nextCollapsed === "right" ? "Preview collapsed" : isCenter ? "Split centered at 50%" : `Split set to ${Math.round(resolved * 100)}%`);
    }
    a.onRatioChange?.(resolved, nextCollapsed);
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const was = rt.current.prevDisabled;
    rt.current.prevDisabled = disabled;
    if (!was && disabled) { rt.current.drag.active = false; setIsDragging(false); setLiveStatus(""); setTargetState(initialRatio, "none", { announce: false }); }
  }, [disabled, initialRatio, setTargetState]);

  useImperativeHandle(ref, () => ({
    setSplit: (ratio, nextCollapsed, snapPulse = true) => setTargetState(ratio, nextCollapsed, { announce: false, snapPulse }),
    reset: () => setTargetState(initialRatio, "none", { announce: false }),
  }), [initialRatio, setTargetState]);

  const endDividerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = rt.current.drag;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    d.active = false; d.pointerId = -1; setIsDragging(false);
    const a = rt.current; a.targetHandleScaleY = 1;
    setTargetState(a.collapsed === "none" && Math.abs(a.targetRatio - 0.5) < 0.015 ? 0.5 : a.targetRatio, a.collapsed, { announce: true });
  };

  const expandRail = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!disabled) setTargetState(rt.current.lastOpenRatio || 0.5, "none", { announce: true, snapPulse: true });
  };

  return (
    <div ref={(el) => { dom.current.container = el; }} className={`relative flex items-stretch select-none ${className}`}>
      <div ref={(el) => { dom.current.leftPane = el; }} className="relative h-full w-[131px] shrink-0 overflow-hidden rounded-[14px] bg-[#F3F3F3] dark:bg-[#1E1E1E]">
        <div ref={(el) => { dom.current.leftContent = el; }} aria-hidden={collapsed === "left"} className="flex h-full w-full flex-col p-[12px]">
          {leftPane ?? (
            <>
              <div className="flex items-center gap-[6px]">
                <span className="h-[5.5px] w-[5.5px] shrink-0 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
                <span className="truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#E8E8E8]">Editor</span>
              </div>
              <div className="mt-[14px] flex flex-col gap-[8px]">
                {EDITOR_BARS.map((cls, i) => <div key={i} className={`h-[6px] rounded-full ${cls}`} />)}
              </div>
              <div className="mt-auto flex items-center gap-[6px]">
                <span className="h-[16px] w-[42px] rounded-full bg-[#E2E2E2] dark:bg-[#2A2A2A]" />
                <span className="h-[16px] w-[28px] rounded-full bg-[#E8E8E8] dark:bg-[#252525]" />
              </div>
            </>
          )}
        </div>
        <button ref={(el) => { dom.current.leftRail = el; }} type="button" disabled={disabled || collapsed !== "left"} tabIndex={!disabled && collapsed === "left" ? 0 : -1} aria-hidden={collapsed !== "left" || undefined} aria-label="Expand editor pane" onClick={expandRail} className={`${RAIL_BASE} ${!disabled && collapsed === "left" ? RAIL_ACTIVE : "pointer-events-none"}`}>
          <PanelLeftOpen className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <div
        role="separator" aria-orientation="vertical" tabIndex={disabled ? -1 : 0}
        aria-label="Resize split panes. Drag horizontally, double-click to center, or use Left and Right arrows."
        aria-valuenow={ratioPct} aria-valuemin={10} aria-valuemax={90}
        onPointerDown={(e) => {
          if (rt.current.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          const rect = dom.current.container?.getBoundingClientRect(), width = rect?.width || DEFAULT_W;
          rt.current.containerW = width; rt.current.targetHandleScaleY = 1.18;
          rt.current.drag = { active: true, pointerId: e.pointerId, containerLeft: rect?.left ?? 0, containerW: width };
          setIsDragging(true); kickLoop();
        }}
        onPointerMove={(e) => {
          const d = rt.current.drag;
          if (!d.active || d.pointerId !== e.pointerId) return;
          const raw = clamp((e.clientX - d.containerLeft - HANDLE_W * 0.5) / Math.max(120, d.containerW - HANDLE_W), 0, 1);
          const col = rt.current.collapsed;
          if (col === "left") { if (raw > EDGE_OUT) setTargetState(raw, "none", { snapPulse: true }); return; }
          if (col === "right") { if (raw < 1 - EDGE_OUT) setTargetState(raw, "none", { snapPulse: true }); return; }
          if (raw < EDGE_IN) { setTargetState(raw, "left", { snapPulse: true }); return; }
          if (raw > 1 - EDGE_IN) { setTargetState(raw, "right", { snapPulse: true }); return; }
          if (Math.abs(raw - 0.5) <= CENTER_BAND) {
            const wasLocked = Math.abs(rt.current.targetRatio - 0.5) < 0.01;
            rt.current.targetRatio = 0.5 + (raw - 0.5) * 0.14; rt.current.targetHandleScaleY = 1.34;
            if (!wasLocked) rt.current.handleScaleYVel = 4.6;
            setCenterLocked(true); setRatioPct(50); kickLoop(); return;
          }
          const bounded = clamp(raw, 0.25, 0.75);
          rt.current.lastOpenRatio = bounded; rt.current.targetRatio = bounded; rt.current.targetHandleScaleY = 1.15;
          setCenterLocked(false); setRatioPct(Math.round(bounded * 100)); kickLoop();
        }}
        onPointerUp={endDividerDrag} onPointerCancel={endDividerDrag}
        onDoubleClick={(e) => { e.stopPropagation(); if (!disabled) setTargetState(0.5, "none", { announce: true, snapPulse: true }); }}
        onKeyDown={(e) => {
          if (disabled) return;
          const cur = rt.current.targetRatio;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            if (rt.current.collapsed === "right") setTargetState(0.5, "none", { announce: true });
            else if (cur <= 0.32) setTargetState(0.1, "left", { announce: true, snapPulse: true });
            else setTargetState(Math.abs(cur - 0.6) < 0.05 ? 0.5 : cur - 0.1, "none", { announce: true });
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            if (rt.current.collapsed === "left") setTargetState(0.5, "none", { announce: true });
            else if (cur >= 0.68) setTargetState(0.9, "right", { announce: true, snapPulse: true });
            else setTargetState(Math.abs(cur - 0.4) < 0.05 ? 0.5 : cur + 0.1, "none", { announce: true });
          } else if (e.key === "Enter" || e.key === "Home") { e.preventDefault(); setTargetState(0.5, "none", { announce: true, snapPulse: true }); }
        }}
        className={`group relative z-20 flex h-full w-[12px] shrink-0 items-center justify-center focus-visible:outline-none ${disabled ? "pointer-events-none" : "cursor-col-resize touch-none"}`}
      >
        <span ref={(el) => { dom.current.pill = el; }} aria-hidden="true" className={`block h-[28px] w-[3px] rounded-full transition-colors duration-150 group-focus-visible:bg-[#141414] dark:group-focus-visible:bg-[#FAFAFA] ${isDragging && centerLocked ? "bg-[#141414] dark:bg-[#FAFAFA]" : isDragging ? "bg-[#525252] dark:bg-[#D4D4D4]" : "bg-[#C8C8C8] [@media(hover:hover)]:group-hover:bg-[#737373] dark:bg-[#424242] dark:[@media(hover:hover)]:group-hover:bg-[#9E9E9E]"}`} />
      </div>

      <div ref={(el) => { dom.current.rightPane = el; }} className="relative h-full w-[131px] shrink-0 overflow-hidden rounded-[14px] bg-[#F5F5F5] dark:bg-[#1B1B1B]">
        <div ref={(el) => { dom.current.rightContent = el; }} aria-hidden={collapsed === "right"} className="flex h-full w-full flex-col p-[12px]">
          {rightPane ?? (
            <>
              <div className="flex items-center gap-[6px]">
                <span className="h-[5.5px] w-[5.5px] shrink-0 rounded-full bg-[#16A34A] dark:bg-[#34D399]" />
                <span className="truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#E8E8E8]">Preview</span>
              </div>
              <div className="mt-[12px] flex flex-1 flex-col items-center justify-center rounded-[10px] bg-[#FFFFFF] p-[10px] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0">
                <div className="h-[22px] w-[22px] rounded-full bg-[#E0E0E0] dark:bg-[#343434]" />
                <div className="mt-[9px] h-[5.5px] w-[72%] rounded-full bg-[#D4D4D4] dark:bg-[#3B3B3B]" />
                <div className="mt-[5px] h-[5px] w-[48%] rounded-full bg-[#E6E6E6] dark:bg-[#2E2E2E]" />
              </div>
            </>
          )}
        </div>
        <button ref={(el) => { dom.current.rightRail = el; }} type="button" disabled={disabled || collapsed !== "right"} tabIndex={!disabled && collapsed === "right" ? 0 : -1} aria-hidden={collapsed !== "right" || undefined} aria-label="Expand preview pane" onClick={expandRail} className={`${RAIL_BASE} ${!disabled && collapsed === "right" ? RAIL_ACTIVE : "pointer-events-none"}`}>
          <PanelRightOpen className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
