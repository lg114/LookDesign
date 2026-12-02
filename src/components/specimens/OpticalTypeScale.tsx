"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

interface OpticalTypeScaleProps {
  interactive?: boolean;
  large?: boolean;
  playing?: boolean;
  compact?: boolean;
  locale?: Locale;
  params?: Record<string, number>;
  /** Screen-pixel pointer deltas are divided by the card zoom. */
  pointerScaleRef?: React.RefObject<number>;
}

const DEFAULT_WIDTH_PX = 520;
const MIN_WIDTH_PX = 270;
const MAX_WIDTH_PX = 700;
const BODY_MEASURE_CH = 58;

/**
 * Optical Type Scale & Alignment Specimen:
 * Demonstrates inverse optical tracking compensation, compressed display leading,
 * balanced headline wrapping, and a clamped 58ch reading measure inside a live
 * resizable typographic frame.
 */
export function OpticalTypeScale({
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  locale = "zh-CN",
  params,
  pointerScaleRef,
}: OpticalTypeScaleProps) {
  const t = MESSAGES[locale];
  const scale = params?.scale ?? 1.28;
  const trackingMult = params?.tracking ?? 1.0;
  const leadingMult = params?.leading ?? 1.0;

  const [frameWidth, setFrameWidth] = useState(DEFAULT_WIDTH_PX);
  const [isResizing, setIsResizing] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const [userTookControl, setUserTookControl] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startW: DEFAULT_WIDTH_PX,
  });

  const reducedMotion = usePrefersReducedMotion();
  const runAutoDemo = playing && !reducedMotion && (!interactive || !userTookControl);

  // Subtle autonomous width breathing to showcase 58ch clamping & balanced wrapping
  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) {
        setFrameWidth(DEFAULT_WIDTH_PX);
      }
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const loop = (now: number) => {
      const elapsed = (now - startTs) % 5200;
      const t = elapsed / 5200;
      // Smooth symmetric oscillation between narrow (~340px) and wide (~640px)
      const wave = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
      const demoW = 340 + wave * 300;
      setFrameWidth(Math.round(demoW));
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [runAutoDemo, interactive]);

  useEffect(() => {
    if (!interactive) {
      setIsResizing(false);
      setUserTookControl(false);
      dragStateRef.current.active = false;
    }
  }, [interactive]);

  const handleResizeDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!interactive) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setUserTookControl(true);
      setIsResizing(true);
      dragStateRef.current = {
        active: true,
        startX: e.clientX,
        startW: frameWidth,
      };
    },
    [interactive, frameWidth]
  );

  const handleResizeMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!interactive || !dragStateRef.current.active) return;
      e.stopPropagation();
      // Symmetric resize from center: delta * 2 tracks edge smoothly under pointer
      const scale = Math.max(0.01, pointerScaleRef?.current ?? 1);
      const dx = ((e.clientX - dragStateRef.current.startX) / scale) * 2;
      const maxAllowed = stageRef.current
        ? Math.min(MAX_WIDTH_PX, stageRef.current.clientWidth - 48)
        : MAX_WIDTH_PX;
      const clamped = Math.max(
        MIN_WIDTH_PX,
        Math.min(maxAllowed, dragStateRef.current.startW + dx)
      );
      setFrameWidth(Math.round(clamped));
    },
    [interactive]
  );

  const handleResizeEnd = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!dragStateRef.current.active) return;
      e.stopPropagation();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragStateRef.current.active = false;
      setIsResizing(false);
    },
    []
  );

  // Derived optical type calculations (proportional across compact / card / large stage)
  const baseBodyPx = large ? 15 : compact ? 7.5 : 10.5;
  const displayRatio = Math.pow(scale, 3.05);
  const displayPx = Math.round(baseBodyPx * displayRatio * 10) / 10;
  const eyebrowPx = Math.max(compact ? 6 : 9, Math.round(baseBodyPx * 0.74 * 10) / 10);

  // Inverse optical tracking compensation:
  // Larger display scale tightens negative tracking; smaller labels open wider positive tracking.
  const scaleNorm = (scale - 1.12) / (1.42 - 1.12); // 0..1
  const baseDisplayEm = -(0.016 + scaleNorm * 0.026);
  const displayTrackingEm = Number((baseDisplayEm * trackingMult).toFixed(4));
  const eyebrowTrackingEm = Number(((0.065 + scaleNorm * 0.025) * trackingMult).toFixed(4));

  // Asymmetric leading: display stays tight while body keeps generous vertical rhythm
  const displayLeading = Number((1.08 + (leadingMult - 1) * 0.22).toFixed(3));
  const bodyLeading = Number((1.65 * leadingMult).toFixed(3));

  const copy = {
    eyebrow: "DEC 2026 · RELEASE v2.4",
    headline: "Offline workspace sync is live for zero-latency editing.",
    bodyCompact:
      "Drafts cache locally so you can keep editing offline, then merge cleanly in under 3s.",
    bodyFull:
      "Drafts and workspace state now cache locally so you can keep writing and editing even on spotty connections. Changes merge cleanly in under 3 seconds once back online.",
    footerLeft: "2 min read",
    footerRight: "Desktop & Mobile",
  };

  // Optical left-edge hang offsets curved/vertical stems subtly so edges align visually
  const opticalHangEm = Number((-0.03 * (0.6 + scaleNorm * 0.4)).toFixed(3));

  // Approximate character count fitting inside current width vs 58ch cap
  const effectiveContentPx = Math.max(180, frameWidth - 56);
  const approxChAtWidth = Math.round(effectiveContentPx / (baseBodyPx * 0.56));
  const clampedMeasureCh = Math.min(BODY_MEASURE_CH, approxChAtWidth);
  const isMeasureCapped = approxChAtWidth > BODY_MEASURE_CH;

  const guidesVisible = interactive && showGuides;

  // Compact / Bench non-large proportional preview width (also breathes cleanly on hover play)
  const previewCardWidthStyle = large
    ? { width: `min(100%, ${frameWidth}px)` }
    : compact
      ? { width: "86%" }
      : { width: `min(90%, ${Math.round(frameWidth * 0.76)}px)` };

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      style={{
        padding: large ? "24px" : compact ? "10px" : "20px",
        background:
          "radial-gradient(ellipse at 50% 0%, #1B1A18 0%, #121110 62%, #0C0B0A 100%)",
      }}
    >
      {/* Interactive Stage Guide Toggle (detail only — bench stays a clean poster) */}
      {interactive ? (
        <button
          type="button"
          data-testid="optical-guides-toggle"
          onClick={(e) => {
            e.stopPropagation();
            setShowGuides((prev) => !prev);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-4 right-4 z-30 inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11px] transition-colors ${
            showGuides
              ? "bg-[#5B86FF]/16 text-[#8CAAFF]"
              : "bg-white/[0.06] text-[#949088] hover:bg-white/[0.1] hover:text-[#D3D0C9]"
          }`}
        >
          {showGuides ? (
            <Eye className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <EyeOff className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{showGuides ? t.guidesOn : t.guidesOff}</span>
        </button>
      ) : null}

      {/* Resizable Typographic Frame */}
      <div
        data-testid="optical-type-frame"
        onClick={(e) => {
          if (interactive) e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (interactive) e.stopPropagation();
        }}
        className={`relative rounded-[12px] transition-[border-color] duration-150 ${
          large ? "px-7 py-6 sm:px-8 sm:py-7" : compact ? "p-3" : "px-6 py-5"
        }`}
        style={{
          ...previewCardWidthStyle,
          border: guidesVisible
            ? isResizing
              ? "1px dashed rgba(91, 134, 255, 0.55)"
              : "1px dashed rgba(247, 246, 243, 0.14)"
            : "1px solid rgba(247, 246, 243, 0.06)",
          background: "rgba(255, 255, 255, 0.018)",
        }}
      >
        {/* 58ch Reading Measure Safety Wall Guide */}
        {guidesVisible ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 bottom-4 left-7 sm:left-8"
            style={{
              width: `${BODY_MEASURE_CH}ch`,
              maxWidth: "calc(100% - 56px)",
              borderRight: isMeasureCapped
                ? "1px dashed rgba(91, 134, 255, 0.45)"
                : "1px dashed transparent",
            }}
          >
            {isMeasureCapped ? (
              <span className="absolute -top-2 right-1.5 rounded bg-[#5B86FF]/15 px-1.5 py-0.5 font-mono text-[9.5px] text-[#8CAAFF] tabular-nums">
                max {BODY_MEASURE_CH}ch
              </span>
            ) : null}
          </div>
        ) : null}

        {/* 1. Micro Eyebrow (+ positive optical tracking) */}
        <div
          className="relative font-mono font-medium uppercase text-[#9C978E]"
          style={{
            fontSize: `${eyebrowPx}px`,
            letterSpacing: `${eyebrowTrackingEm}em`,
            lineHeight: 1.3,
          }}
        >
          <span>{copy.eyebrow}</span>
          {guidesVisible ? (
            <span className="ml-2.5 text-[10px] font-normal normal-case tracking-normal text-[#5B86FF] tabular-nums">
              +{eyebrowTrackingEm.toFixed(3)}em
            </span>
          ) : null}
        </div>

        {/* 2. Display Headline (- negative optical tracking + tight leading + text-wrap: balance + optical hang) */}
        <h3
          data-testid="optical-headline"
          className="relative font-semibold text-[#F5F3EE]"
          style={{
            marginTop: large ? "10px" : compact ? "4px" : "7px",
            marginLeft: `${opticalHangEm}em`,
            fontSize: `${displayPx}px`,
            letterSpacing: `${displayTrackingEm}em`,
            lineHeight: displayLeading,
            textWrap: "balance",
          }}
        >
          {copy.headline}
        </h3>

        {guidesVisible ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#8CAAFF]/85 tabular-nums">
            <span>{displayPx}px</span>
            <span>·</span>
            <span>{displayTrackingEm.toFixed(3)}em tracking</span>
            <span>·</span>
            <span>{displayLeading} leading</span>
          </div>
        ) : null}

        {/* 3. Clamped Body Paragraph (max-width: 58ch + generous reading leading + text-wrap: pretty) */}
        <p
          data-testid="optical-body"
          className="relative text-[#C9C4BA]"
          style={{
            marginTop: large ? "14px" : compact ? "5px" : "10px",
            maxWidth: `${BODY_MEASURE_CH}ch`,
            fontSize: `${baseBodyPx}px`,
            lineHeight: bodyLeading,
            textWrap: "pretty",
          }}
        >
          {compact ? copy.bodyCompact : copy.bodyFull}
        </p>

        {/* 4. Hairline-Free Tabular Metadata Row */}
        <div
          className="relative flex items-center justify-between gap-4 font-mono text-[#8E8980] tabular-nums"
          style={{
            marginTop: large ? "18px" : compact ? "6px" : "12px",
            fontSize: large ? "11.5px" : compact ? "6px" : "8.5px",
            letterSpacing: "0.02em",
          }}
        >
          <span>{guidesVisible ? `scale ${scale.toFixed(2)}× · measure ${clampedMeasureCh}ch` : copy.footerLeft}</span>
          <span>{guidesVisible ? `leading ${bodyLeading}` : copy.footerRight}</span>
        </div>

        {/* Interactive Right-Edge Width Scrub Handle (Demo Mode Only) */}
        {interactive ? (
          <button
            type="button"
            data-testid="optical-resize-handle"
            aria-label="Drag to resize container width"
            title={t.resizeWidthHint}
            onPointerDown={handleResizeDown}
            onPointerMove={handleResizeMove}
            onPointerUp={handleResizeEnd}
            onPointerCancel={handleResizeEnd}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setUserTookControl(true);
              setFrameWidth(DEFAULT_WIDTH_PX);
            }}
            className="group absolute top-1/2 -right-3 flex h-14 w-6 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#5B86FF]"
            style={{ touchAction: "none" }}
          >
            <span
              className={`h-8 w-[3px] rounded-full transition-all duration-150 ${
                isResizing
                  ? "h-10 bg-[#5B86FF]"
                  : "bg-[#F5F3EE]/35 group-hover:bg-[#F5F3EE]/75"
              }`}
            />
          </button>
        ) : null}
      </div>
    </div>
  );
}
