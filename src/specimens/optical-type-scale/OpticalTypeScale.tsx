"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { MESSAGES } from "@/lib/i18n";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const DEFAULT_W = 520;
const MIN_W = 270;
const MAX_W = 700;
const BODY_CH = 58;

const computeTelemetry = (w: number, bodyPx: number) => {
  const ch = Math.round(Math.max(180, w - 56) / (bodyPx * 0.56));
  return { measureCh: Math.min(BODY_CH, ch), capped: ch > BODY_CH };
};

export function OpticalTypeScale({ interactive = false, large = false, playing = false, compact = false, locale = "zh-CN", params }: SpecimenComponentProps) {
  const t = MESSAGES[locale];
  const scale = params?.scale ?? 1.28;
  const trackingMult = params?.tracking ?? 1.0;
  const leadingMult = params?.leading ?? 1.0;
  const baseBodyPx = large ? 15 : compact ? 7.5 : 9.5;

  const [isResizing, setIsResizing] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const [announcedW, setAnnouncedW] = useState(DEFAULT_W);
  const [telemetry, setTelemetry] = useState(() => computeTelemetry(DEFAULT_W, baseBodyPx));
  const { runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const widthRef = useRef(DEFAULT_W);
  const dragRef = useRef({ active: false, startX: 0, startW: DEFAULT_W });
  const guidesVisible = large && showGuides;

  const setFrameW = useCallback((w: number) => {
    widthRef.current = w;
    frameRef.current?.style.setProperty("--frame-w", `${Math.round(w)}px`);
  }, []);

  useEffect(() => {
    const el = frameRef.current;
    if (!large || !guidesVisible || !el) return;
    const sync = () => {
      const next = computeTelemetry(el.clientWidth || widthRef.current, baseBodyPx);
      setTelemetry((p) => (p.measureCh === next.measureCh && p.capped === next.capped ? p : next));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [large, guidesVisible, baseBodyPx]);

  useEffect(() => {
    if (!interactive) { setIsResizing(false); dragRef.current.active = false; setFrameW(DEFAULT_W); }
  }, [interactive, setFrameW]);

  const maxW = () => (stageRef.current ? Math.min(MAX_W, stageRef.current.clientWidth - 48) : MAX_W);
  const norm = (scale - 1.12) / (1.42 - 1.12);
  const displayPx = Math.round(baseBodyPx * Math.pow(scale, 3.05) * 10) / 10;
  const eyebrowPx = Math.max(compact ? 6 : 9, Math.round(baseBodyPx * 0.74 * 10) / 10);
  const displayTrack = Number((-(0.016 + norm * 0.026) * trackingMult).toFixed(4));
  const eyebrowTrack = Number(((0.065 + norm * 0.025) * trackingMult).toFixed(4));
  const displayLead = Number((1.08 + (leadingMult - 1) * 0.22).toFixed(3));
  const bodyLead = Number((1.65 * leadingMult).toFixed(3));
  const animCls = runAutoDemo ? (large ? "optical-breathe-stage" : !compact ? "optical-breathe-card" : "") : "";

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{
        padding: large ? "24px" : compact ? "10px" : "16px",
        background: large
          ? "radial-gradient(ellipse at 50% 0%, #171717 0%, #101010 62%, #0A0A0A 100%)"
          : "radial-gradient(ellipse at 50% 0%, #1B1B1B 0%, #151515 62%, #131313 100%)",
      }}
    >
      {large && interactive ? (
        <button
          type="button"
          data-testid="optical-guides-toggle"
          onClick={(e) => { e.stopPropagation(); setShowGuides((p) => !p); }}
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-4 right-4 z-30 inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${showGuides ? "bg-[#5B86FF]/16 text-[#8CAAFF]" : "bg-white/[0.06] text-[#858585] hover:bg-white/[0.1] hover:text-[#D4D4D4]"}`}
        >
          {showGuides ? <Eye className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" /> : <EyeOff className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
          <span>{showGuides ? t.guidesOn : t.guidesOff}</span>
        </button>
      ) : null}

      <div
        ref={frameRef}
        data-testid="optical-type-frame"
        onClick={(e) => interactive && e.stopPropagation()}
        onPointerDown={(e) => interactive && e.stopPropagation()}
        className={`relative rounded-[12px] transition-[border-color] duration-150 ${animCls} ${large ? "px-7 py-6 sm:px-8 sm:py-7" : compact ? "p-3" : "px-4 py-3.5 sm:px-5 sm:py-4"}`}
        style={{
          ...(animCls ? {} : large ? { width: `min(100%, var(--frame-w, ${DEFAULT_W}px))` } : compact ? { width: "86%" } : { width: `min(90%, calc(var(--frame-w, ${DEFAULT_W}px) * 0.76))` }),
          border: guidesVisible ? (isResizing ? "1px dashed rgba(91, 134, 255, 0.55)" : "1px dashed rgba(255, 255, 255, 0.14)") : "1px solid rgba(255, 255, 255, 0.06)",
          background: "rgba(255, 255, 255, 0.018)",
        }}
      >
        {guidesVisible ? (
          <div aria-hidden="true" className="pointer-events-none absolute top-4 bottom-4 left-7 sm:left-8" style={{ width: `${BODY_CH}ch`, maxWidth: "calc(100% - 56px)", borderRight: telemetry.capped ? "1px dashed rgba(91, 134, 255, 0.45)" : "1px dashed transparent" }}>
            {telemetry.capped ? <span className="absolute -top-2 right-1.5 rounded bg-[#5B86FF]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#8CAAFF] tabular-nums">max {BODY_CH}ch</span> : null}
          </div>
        ) : null}

        <div className="relative font-medium uppercase text-[#A3A3A3]" style={{ fontSize: `${eyebrowPx}px`, letterSpacing: `${eyebrowTrack}em`, lineHeight: 1.3 }}>
          <span>DEC 2026 · RELEASE v2.4</span>
          {guidesVisible ? <span className="ml-2.5 text-[10px] font-normal normal-case tracking-normal text-[#5B86FF] tabular-nums">+{eyebrowTrack.toFixed(3)}em</span> : null}
        </div>

        <h3 data-testid="optical-headline" className="relative font-semibold text-[#FFFFFF]" style={{ marginTop: large ? "10px" : compact ? "4px" : "7px", marginLeft: `${(-0.03 * (0.6 + norm * 0.4)).toFixed(3)}em`, fontSize: `${displayPx}px`, letterSpacing: `${displayTrack}em`, lineHeight: displayLead, textWrap: "balance" }}>
          Offline workspace sync is live for zero-latency editing.
        </h3>

        {guidesVisible ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] text-[#8CAAFF] tabular-nums">
            <span>{displayPx}px</span><span>·</span><span>{displayTrack.toFixed(3)}em tracking</span><span>·</span><span>{displayLead} leading</span>
          </div>
        ) : null}

        <p data-testid="optical-body" className="relative text-[#D4D4D4]" style={{ marginTop: large ? "14px" : compact ? "5px" : "10px", maxWidth: `${BODY_CH}ch`, fontSize: `${baseBodyPx}px`, lineHeight: bodyLead, textWrap: "pretty" }}>
          {compact ? "Drafts cache locally so you can keep editing offline, then merge cleanly in under 3s." : "Drafts and workspace state now cache locally so you can keep writing and editing even on spotty connections. Changes merge cleanly in under 3 seconds once back online."}
        </p>

        <div className="relative flex items-center justify-between gap-4 text-[#858585] tabular-nums" style={{ marginTop: large ? "18px" : compact ? "6px" : "12px", fontSize: large ? "11.5px" : compact ? "6px" : "8.5px", letterSpacing: "0.02em" }}>
          <span>{guidesVisible ? `scale ${scale.toFixed(2)}× · measure ${telemetry.measureCh}ch` : "2 min read"}</span>
          <span>{guidesVisible ? `leading ${bodyLead}` : "Desktop & Mobile"}</span>
        </div>

        {large && interactive ? (
          <button
            type="button"
            role="slider"
            data-testid="optical-resize-handle"
            aria-label={t.resizeWidthLabel}
            aria-valuemin={MIN_W}
            aria-valuemax={MAX_W}
            aria-valuenow={announcedW}
            aria-valuetext={`${announcedW}px`}
            title={t.resizeWidthHint}
            onPointerDown={(e) => {
              e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
              const cur = frameRef.current?.clientWidth || widthRef.current;
              setFrameW(cur); stopAutoDemo(); setIsResizing(true);
              dragRef.current = { active: true, startX: e.clientX, startW: cur };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              e.stopPropagation();
              setFrameW(Math.max(MIN_W, Math.min(maxW(), dragRef.current.startW + (e.clientX - dragRef.current.startX) * 2)));
            }}
            onPointerUp={(e) => {
              if (!dragRef.current.active) return;
              e.stopPropagation();
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
              dragRef.current.active = false; setIsResizing(false); setAnnouncedW(Math.round(widthRef.current));
            }}
            onPointerCancel={() => { dragRef.current.active = false; setIsResizing(false); }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 60 : 24, cur = frameRef.current?.clientWidth || widthRef.current, mw = maxW();
              const nextMap: Record<string, number> = { ArrowRight: Math.min(mw, cur + step), ArrowUp: Math.min(mw, cur + step), ArrowLeft: Math.max(MIN_W, cur - step), ArrowDown: Math.max(MIN_W, cur - step), Home: MIN_W, End: mw, Enter: DEFAULT_W, " ": DEFAULT_W };
              if (!(e.key in nextMap)) return;
              e.preventDefault(); e.stopPropagation(); stopAutoDemo(); setFrameW(nextMap[e.key]); setAnnouncedW(Math.round(nextMap[e.key]));
            }}
            onDoubleClick={(e) => { e.stopPropagation(); stopAutoDemo(); setFrameW(DEFAULT_W); setAnnouncedW(DEFAULT_W); }}
            className="group absolute top-1/2 -right-3 flex h-14 w-6 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full select-none focus-visible:outline-2 focus-visible:outline-[#5B86FF]"
            style={{ touchAction: "pan-y" }}
          >
            <span className={`h-8 w-[3px] rounded-full transition-[height,background-color] duration-150 ease-out ${isResizing ? "h-10 bg-[#5B86FF]" : "bg-white/35 group-hover:bg-white/75"}`} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
