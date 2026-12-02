"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Specimen } from "@/data/specimens";
import type { Locale } from "@/lib/i18n";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { TactileRatchetStepper } from "@/components/specimens/TactileRatchetStepper";
import { OpticalTypeScale } from "@/components/specimens/OpticalTypeScale";
import { BilingualTextMorph } from "@/components/specimens/BilingualTextMorph";

interface SpecimenPreviewProps {
  specimen: Specimen;
  /** Active display locale */
  locale?: Locale;
  /** Whether the demo is actively playing */
  playing: boolean;
  /** Whether interactive pointer controls inside the specimen are enabled */
  interactive?: boolean;
  /** Playback speed multiplier (0.5 or 1) */
  playbackRate?: number;
  /** Live tunable motion parameters keyed by SpecimenControl.key */
  params?: Record<string, number>;
  /** Reset back to posterProgress when paused (true for wall thumbnails, false for modal flip pause) */
  resetOnPause?: boolean;
  /** Controlled progress [0, 1] when scrubbed in modal or showing a fixed screen */
  controlledProgress?: number | null;
  /** Called on animation frames when playing */
  onProgressChange?: (p: number) => void;
  /** Large presentation mode inside detail modal */
  large?: boolean;
  /** Compact thumbnail mode (hides floating cursor labels to prevent overlap) */
  compact?: boolean;
  /** Live card zoom so pointer physics stay 1:1 with the finger. */
  pointerScaleRef?: React.RefObject<number>;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return r2(1 - Math.pow(1 - c, 3));
}

function pingPong(t: number): number {
  const c = clamp01(t);
  return r2(c < 0.5 ? c * 2 : (1 - c) * 2);
}

/** Studio pointer cursor seen in curated UI motion recordings */
function StudioCursor({
  x,
  y,
  pressing = false,
  label,
  compact = false,
}: {
  x: number;
  y: number;
  pressing?: boolean;
  label?: string;
  compact?: boolean;
}) {
  if (compact) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-20 transition-transform duration-75"
      style={{
        left: `${r2(x)}%`,
        top: `${r2(y)}%`,
        transform: `translate(-2px, -2px) scale(${pressing ? 0.88 : 1})`,
      }}
    >
      <svg width="16" height="18" viewBox="0 0 16 18" fill="none">
        <path
          d="M1.5 1.5L14 9.5L8.2 10.6L5.5 16L1.5 1.5Z"
          fill="#2495FF"
          stroke="#FFFFFF"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      {label ? (
        <span className="ml-3 -mt-1 inline-block rounded bg-[#2495FF] px-1.5 py-0.5 text-[9px] font-medium text-white shadow-sm">
          {label}
        </span>
      ) : null}
    </div>
  );
}

const CANONICAL_STAGE_WIDTH = 336;

export function SpecimenPreview({
  specimen,
  locale = "zh-CN",
  playing,
  interactive = true,
  playbackRate = 1,
  params,
  resetOnPause = true,
  controlledProgress = null,
  onProgressChange,
  large = false,
  compact = false,
  pointerScaleRef,
}: SpecimenPreviewProps) {
  const [internalProgress, setInternalProgress] = useState(specimen.posterProgress);
  const progressRef = useRef(specimen.posterProgress);
  const onProgressRef = useRef(onProgressChange);
  onProgressRef.current = onProgressChange;

  const reducedMotion = usePrefersReducedMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [hostWidth, setHostWidth] = useState<number>(CANONICAL_STAGE_WIDTH);

  useLayoutEffect(() => {
    if (!large) return;
    const el = hostRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setHostWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [large, specimen.id]);

  const effectiveRate = params?.speed ?? playbackRate;

  useEffect(() => {
    progressRef.current = specimen.posterProgress;
    setInternalProgress(specimen.posterProgress);
  }, [specimen.id, specimen.posterProgress]);

  useEffect(() => {
    if (controlledProgress !== null && controlledProgress !== undefined) {
      progressRef.current = controlledProgress;
      setInternalProgress(controlledProgress);
    }
  }, [controlledProgress]);

  useEffect(() => {
    if (!playing || reducedMotion) {
      if (resetOnPause && (controlledProgress === null || controlledProgress === undefined)) {
        progressRef.current = specimen.posterProgress;
        setInternalProgress(specimen.posterProgress);
      }
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      const next = (progressRef.current + (dt * effectiveRate) / specimen.durationMs) % 1;
      progressRef.current = next;
      setInternalProgress(next);
      onProgressRef.current?.(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, reducedMotion, effectiveRate, resetOnPause, specimen.durationMs, specimen.posterProgress, controlledProgress]);

  const p = controlledProgress ?? internalProgress;
  const scaleCls = "text-[10px]";

  // Native interactive specimens bypass CSS zoom so pointer capture & spring coordinates remain 1:1 exact
  if (specimen.visualId === "tactile-ratchet-stepper") {
    return (
      <TactileRatchetStepper
        interactive={interactive && !compact}
        large={large}
        playing={playing}
        compact={compact}
        params={params}
        pointerScaleRef={pointerScaleRef}
      />
    );
  }

  if (specimen.visualId === "optical-type-scale") {
    return (
      <OpticalTypeScale
        interactive={interactive && !compact}
        large={large}
        playing={playing}
        compact={compact}
        locale={locale}
        params={params}
        pointerScaleRef={pointerScaleRef}
      />
    );
  }

  if (specimen.visualId === "bilingual-text-morph") {
    return (
      <BilingualTextMorph
        interactive={interactive && !compact}
        large={large}
        playing={playing && !reducedMotion}
        compact={compact}
        params={params}
      />
    );
  }

  const renderScene = (): React.ReactNode => {
  switch (specimen.visualId) {
    case "kyoto-entrance": {
      const travel = params?.travel ?? 10;
      const blurMax = params?.blur ?? 3;
      const s1 = easeOutCubic((p - 0.05) / 0.28);
      const s2 = easeOutCubic((p - 0.18) / 0.28);
      const s3 = easeOutCubic((p - 0.32) / 0.28);
      const cx = 32 + easeOutCubic((p - 0.35) / 0.45) * 26;
      const cy = 62 + Math.sin(p * Math.PI * 2) * 5;
      return (
        <div
          className={`relative h-full w-full overflow-hidden select-none ${scaleCls}`}
          style={{
            background:
              "linear-gradient(155deg, #6E91C6 0%, #9EB8DE 45%, #D9CFCB 82%, #978DA1 100%)",
          }}
        >
          {/* Floating dark pill bar */}
          <div className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full bg-[#1C1E22]/90 px-3 py-1 text-[8px] text-white/80">
            <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-white">Notes</span>
            <span>Bookmarks</span>
            <span>Read</span>
            <span>Timeline</span>
          </div>

          {/* Reading sheet */}
          <div className="mx-4 mt-2.5 h-[76%] rounded-lg border border-white/80 bg-white/95 p-4 text-[#18181B]">
            <div className="mb-2 flex items-center justify-between text-[8px] text-neutral-400">
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400/80" />
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400/80" />
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
                <span className="ml-1.5 font-medium text-neutral-500">Reading list</span>
              </div>
              <span>Search</span>
            </div>

            <div className="mx-auto max-w-[82%] pt-2">
              <div
                style={{
                  opacity: r2(0.35 + s1 * 0.65),
                  transform: `translateY(${r2((1 - s1) * travel)}px)`,
                  filter: `blur(${r2((1 - s1) * blurMax)}px)`,
                }}
              >
                <div className="text-[7px] text-neutral-400">Travel notes</div>
                <div className="mt-0.5 text-[13px] font-semibold tracking-tight text-neutral-900">
                  A week of spring in Kyoto
                </div>
              </div>

              <div
                className="mt-2 space-y-1.5 text-[8px] leading-relaxed text-neutral-500"
                style={{
                  opacity: r2(0.25 + s2 * 0.75),
                  transform: `translateY(${r2((1 - s2) * travel)}px)`,
                  filter: `blur(${r2((1 - s2) * blurMax * 0.6)}px)`,
                }}
              >
                <p>
                  We walked the Philosopher&apos;s Path early, with cherry petals drifting
                  quietly across the stone canal.
                </p>
                <p>
                  By noon the light had turned soft, so we rested at a small timber tea house
                  near Ginkaku-ji.
                </p>
              </div>

              <div
                className="mt-3 flex gap-1.5"
                style={{
                  opacity: r2(0.2 + s3 * 0.8),
                  transform: `translateY(${r2((1 - s3) * (travel * 0.8))}px)`,
                }}
              >
                {["Kyoto", "Spring", "Walks"].map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[7px] text-neutral-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <StudioCursor x={cx} y={cy} pressing={p > 0.65 && p < 0.76} label="Ease" compact={compact} />
        </div>
      );
    }

    case "launch-delay": {
      const delayMs = Math.round(params?.delay ?? 180);
      const threshold = r2(0.06 + (delayMs / 360) * 0.36);
      const activeIdx = Math.floor(p * 4) % 4;
      const showPopover = p > threshold && p < 0.9;
      const cx = 62 + Math.sin(p * Math.PI * 2) * 12;
      const cy = 28 + activeIdx * 11;
      return (
        <div
          className={`relative h-full w-full overflow-hidden p-3 select-none ${scaleCls}`}
          style={{
            background: "linear-gradient(145deg, #E8CBAE 0%, #D9B79B 48%, #B9987E 100%)",
          }}
        >
          <div className="flex h-full w-full overflow-hidden rounded-lg border border-black/10 bg-white text-[#18181B]">
            {/* Sidebar */}
            <div className="w-[30%] border-r border-neutral-100 bg-[#F9F8F6] p-2.5 text-[8px] text-neutral-500">
              <div className="mb-2 flex items-center gap-1 font-semibold text-neutral-800">
                <span className="h-2 w-2 rounded-sm bg-orange-500" />
                Product
              </div>
              {["Home", "Inbox", "Launch plan", "Research", "Changelog"].map((item, idx) => (
                <div
                  key={item}
                  className={`mb-1 rounded px-1.5 py-1 ${
                    idx === 2 ? "bg-neutral-200/80 font-medium text-neutral-900" : ""
                  }`}
                >
                  {item}
                </div>
              ))}
            </div>

            {/* Doc body */}
            <div className="relative flex-1 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-[7px] text-neutral-400">
                <span>Docs</span>
                <span>/</span>
                <span className="text-neutral-700">Launch plan</span>
              </div>
              <div className="text-[12px] font-semibold text-neutral-900">
                Launch plan
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                {["#6366F1", "#EC4899", "#F59E0B", "#10B981"].map((c, i) => (
                  <span
                    key={c}
                    className="h-3 w-3 rounded-full border border-white transition-transform"
                    style={{
                      background: c,
                      transform: i === activeIdx ? "scale(1.22)" : "scale(1)",
                    }}
                  />
                ))}
              </div>
              <div className="mt-3 space-y-2 text-[8px] text-neutral-500">
                <div className="font-medium text-neutral-800">This week</div>
                {[
                  "Finalize onboarding micro-delays",
                  "Record 60fps interaction passes",
                  "Ship bilingual compact counters",
                ].map((line, i) => (
                  <div
                    key={line}
                    className={`flex items-center gap-1.5 rounded px-1.5 py-1 transition-colors ${
                      i === activeIdx % 3 ? "bg-blue-50 text-blue-900" : ""
                    }`}
                  >
                    <span className="h-2 w-2 rounded-[2px] border border-neutral-300" />
                    <span className="truncate">{line}</span>
                  </div>
                ))}
              </div>

              {/* Delayed hover preview card */}
              <div
                className="absolute right-3 bottom-3 w-[62%] rounded-md border border-neutral-200 bg-white p-2 shadow-sm transition-all duration-150"
                style={{
                  opacity: showPopover ? 1 : 0,
                  transform: showPopover ? "translateY(0)" : "translateY(6px)",
                }}
              >
                <div className="text-[7px] font-semibold text-blue-600">Intent {delayMs}ms</div>
                <div className="mt-0.5 text-[7px] text-neutral-500">
                  Warm switch window active (0ms)
                </div>
              </div>
            </div>
          </div>
          <StudioCursor x={cx} y={cy} label={`${delayMs}ms`} compact={compact} />
        </div>
      );
    }

    case "ai-dot-matrix": {
      const contrast = params?.contrast ?? 2.2;
      const patterns = [
        "Radial",
        "Sweep",
        "Spiral",
        "Pulse",
        "Wave",
        "Orbit",
        "Lattice",
        "Scan",
        "Converge",
      ];
      return (
        <div className="grid h-full w-full grid-cols-3 grid-rows-3 gap-1.5 bg-[#08090B] p-2.5 select-none">
          {patterns.map((name, tileIdx) => (
            <div
              key={name}
              className="flex flex-col items-center justify-between rounded-[6px] border border-white/[0.08] bg-[#0D0E12] p-1.5"
            >
              <span className="self-start font-mono text-[6px] text-white/35">{name}</span>
              <div className="grid grid-cols-5 gap-[3px]">
                {Array.from({ length: 25 }).map((_, dotIdx) => {
                  const row = Math.floor(dotIdx / 5);
                  const col = dotIdx % 5;
                  const dist = Math.hypot(row - 2, col - 2);
                  const phase =
                    tileIdx % 3 === 0
                      ? dist * 0.65
                      : tileIdx % 3 === 1
                        ? (row + col) * 0.38
                        : Math.atan2(row - 2, col - 2) + dist * 0.35;
                  const wave = 0.5 + 0.5 * Math.sin(p * Math.PI * 2 - phase + tileIdx * 0.5);
                  const opacity = r2(0.14 + Math.pow(wave, contrast) * 0.86);
                  return (
                    <span
                      key={dotIdx}
                      className="h-[3px] w-[3px] rounded-full bg-[#ECEEF2]"
                      style={{ opacity }}
                    />
                  );
                })}
              </div>
              <span className="h-1" />
            </div>
          ))}
        </div>
      );
    }

    case "tangerine-arc": {
      const arcDeg = params?.arc ?? 18;
      const depthPx = params?.depth ?? 28;
      const gradients = [
        "linear-gradient(150deg, #FF7B89 0%, #FFB199 55%, #FFE3B3 100%)",
        "linear-gradient(150deg, #9C7BFF 0%, #E0A3FF 55%, #FFD1DC 100%)",
        "linear-gradient(150deg, #FF5E42 0%, #FF9A44 55%, #FCD34D 100%)",
        "linear-gradient(150deg, #1CB5E0 0%, #5EEAD4 55%, #A7F3D0 100%)",
        "linear-gradient(150deg, #FF4D8D 0%, #FF85B3 55%, #FBCFE8 100%)",
      ];
      const shift = Math.sin(p * Math.PI * 2) * 0.7;
      return (
        <div className="relative flex h-full w-full flex-col items-center justify-between overflow-hidden bg-[#FAFAFA] py-4 select-none">
          <div className="h-1" />
          <div
            className="flex w-full items-center justify-center gap-2 px-3"
            style={{ perspective: "900px" }}
          >
            {gradients.map((bg, i) => {
              const offset = r2(i - 2 + shift);
              const rotY = r2(offset * -arcDeg);
              const z = r2(-Math.abs(offset) * depthPx);
              const scale = r2(1 - Math.abs(offset) * 0.055);
              return (
                <div
                  key={i}
                  className="h-24 w-14 shrink-0 rounded-lg border border-black/5"
                  style={{
                    background: bg,
                    transform: `translateZ(${z}px) rotateY(${rotY}deg) scale(${scale})`,
                  }}
                />
              );
            })}
          </div>
          <div className="text-center">
            <div className="text-[10px] font-semibold tracking-tight text-neutral-900">
              Tangerine
            </div>
            <div className="font-mono text-[7px] text-neutral-400">ARC 05</div>
          </div>
          <StudioCursor x={66 + shift * 14} y={50} label="Drag" compact={compact} />
        </div>
      );
    }

    case "four-series-scroll": {
      const zoom = params?.zoom ?? 0.14;
      const parallax = params?.parallax ?? 8;
      const scrollY = pingPong(p);
      return (
        <div className="relative h-full w-full overflow-hidden bg-[#ECECE7] p-3 text-[#111214] select-none">
          <div className="flex items-center justify-between border-b border-black/15 pb-1.5 text-[7px]">
            <span className="font-semibold">Lovlight</span>
            <div className="flex gap-2 text-neutral-500">
              <span>Archive</span>
              <span>Series</span>
              <span>Index</span>
            </div>
          </div>

          <div
            className="mt-1 font-serif text-[30px] leading-none tracking-[-0.04em] text-[#0D0E10]"
            style={{ transform: `translateY(${r2(-scrollY * (parallax * 0.75))}px)` }}
          >
            Four series
          </div>

          <div className="mt-2 grid h-[64%] grid-cols-12 gap-2">
            <div className="col-span-5 flex flex-col justify-between border-t border-black/15 pt-2">
              <div>
                <div className="text-[10px] font-medium leading-tight">Field Recordings</div>
                <p className="mt-1.5 text-[7px] leading-relaxed text-neutral-600">
                  Winter conifer canopies documented across five northern elevations.
                </p>
              </div>
              <div className="font-mono text-[7px] text-neutral-500">
                {String(Math.round(scrollY * 100)).padStart(2, "0")}% SCROLL
              </div>
            </div>

            <div className="col-span-7 overflow-hidden rounded-[4px] border border-black/10">
              <div
                className="h-full w-full"
                style={{
                  background:
                    "radial-gradient(circle at 25% 25%, #DCE8F2 0%, #64829E 42%, #243748 78%, #101A24 100%)",
                  transform: `scale(${r2(1.02 + scrollY * zoom)}) translateY(${r2(-scrollY * parallax)}px)`,
                }}
              >
                {/* Pine vertical stripe texture */}
                <div
                  className="h-full w-full opacity-45"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 2px, transparent 2px, transparent 7px)",
                  }}
                />
              </div>
            </div>
          </div>

          <StudioCursor x={60} y={70 - scrollY * 18} label={`${Math.round(scrollY * 100)}%`} compact={compact} />
        </div>
      );
    }

    case "toast-notification": {
      const toastVisible = p > 0.2 && p < 0.88;
      const expanded = p > 0.45 && p < 0.8;
      return (
        <div
          className="relative h-full w-full overflow-hidden p-3 select-none"
          style={{
            background: "linear-gradient(150deg, #D8D4D0 0%, #ABA7A2 100%)",
          }}
        >
          <div className="relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-black/10 bg-white text-[#18181B]">
            <div className="flex items-center justify-between border-b border-neutral-100 px-3 py-2 text-[8px]">
              <span className="font-semibold text-neutral-800">Good evening, Mira</span>
              <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-[7px] text-white">
                New task
              </span>
            </div>
            <div className="flex-1 space-y-1.5 p-3 text-[8px]">
              {[
                { t: "Sync Q3 design tokens", s: "Done", c: "bg-emerald-500" },
                { t: "Audit modal contrast ratios", s: "In progress", c: "bg-blue-500" },
                { t: "Record slow-mo transition demo", s: "Review", c: "bg-amber-500" },
                { t: "Publish bilingual skill spec", s: "Queued", c: "bg-neutral-400" },
              ].map((row) => (
                <div
                  key={row.t}
                  className="flex items-center justify-between rounded border border-neutral-100 bg-neutral-50/70 px-2 py-1.5"
                >
                  <span className="truncate font-medium text-neutral-700">{row.t}</span>
                  <span className="flex items-center gap-1 text-[7px] text-neutral-500">
                    <span className={`h-1.5 w-1.5 rounded-full ${row.c}`} />
                    {row.s}
                  </span>
                </div>
              ))}
            </div>

            {/* Stacked Toast */}
            <div className="pointer-events-none absolute right-2.5 bottom-2.5 flex w-[62%] flex-col items-end gap-1">
              <div
                className="w-full rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 shadow-sm transition-all duration-200"
                style={{
                  opacity: toastVisible ? (expanded ? 0.95 : 0.65) : 0,
                  transform: expanded
                    ? "translateY(0) scale(1)"
                    : "translateY(14px) scale(0.94)",
                }}
              >
                <div className="text-[7px] font-medium text-neutral-700">
                  Design spec synced to docs/
                </div>
              </div>
              <div
                className="w-full rounded-md border border-neutral-200 bg-[#141518] px-2.5 py-1.5 text-white shadow-md transition-all duration-200"
                style={{
                  opacity: toastVisible ? 1 : 0,
                  transform: toastVisible ? "translateY(0)" : "translateY(10px)",
                }}
              >
                <div className="flex items-center justify-between text-[7px]">
                  <span className="font-medium">Task marked complete</span>
                  <span className="text-blue-400">Undo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case "loading-four-states": {
      const stage = Math.floor(p * 4) % 4;
      const barWidth = ((p * 100) % 100).toFixed(0);
      return (
        <div
          className="relative h-full w-full overflow-hidden p-3 select-none"
          style={{
            background: "linear-gradient(160deg, #8AC2EC 0%, #C6E3F7 55%, #7AA7CE 100%)",
          }}
        >
          <div className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-white/70 bg-white text-[#18181B]">
            {/* Hairline top loader */}
            <div className="h-[2px] w-full bg-neutral-100">
              <div
                className="h-full bg-[#2563EB]"
                style={{ width: `${barWidth}%` }}
              />
            </div>

            <div className="flex items-center justify-between border-b border-neutral-100 px-3 py-2 text-[8px]">
              <span className="font-semibold text-neutral-800">Good morning, Mira</span>
              <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[7px] text-blue-700">
                {["01 Silent", "02 Hairline", "03 Skeleton", "04 Stage"][stage]}
              </span>
            </div>

            <div className="flex-1 space-y-2 p-3">
              {[0, 1, 2, 3].map((row) => {
                const isSkeleton = stage === 2 && row >= 1;
                return (
                  <div
                    key={row}
                    className="flex items-center justify-between rounded border border-neutral-100 px-2 py-2"
                  >
                    {isSkeleton ? (
                      <>
                        <div className="h-2.5 w-[55%] rounded bg-neutral-200/90" />
                        <div className="h-2.5 w-[18%] rounded bg-neutral-100" />
                      </>
                    ) : (
                      <>
                        <span className="text-[8px] font-medium text-neutral-700">
                          {[
                            "Hero video poster frames",
                            "Zero-CLS masonry columns",
                            "Darkroom token contrast",
                            "Export Skill bundle CLI",
                          ][row]}
                        </span>
                        <span className="font-mono text-[7px] text-neutral-400">
                          {stage === 3 && row === 0 ? `${barWidth}%` : "Ready"}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <StudioCursor x={66} y={24} label="Stage" compact={compact} />
        </div>
      );
    }

    case "holo-3d-card": {
      const tiltMax = params?.tilt ?? 18;
      const glareAlpha = r2(params?.glare ?? 0.48);
      const angle = p * Math.PI * 2;
      const rotY = r2(Math.sin(angle) * tiltMax);
      const rotX = r2(Math.cos(angle) * (tiltMax * 0.56));
      const glareX = r2(50 - rotY * 2.1);
      const glareY = r2(50 + rotX * 2.2);
      return (
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, #1A2456 0%, #090C1C 62%, #05060C 100%)",
            perspective: "900px",
          }}
        >
          <div
            className="relative flex h-[72%] w-[56%] flex-col justify-between overflow-hidden rounded-xl border border-white/25 p-3.5 text-white"
            style={{
              background:
                "linear-gradient(145deg, #2742D8 0%, #162270 55%, #0F1440 100%)",
              transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
            }}
          >
            {/* Specular holographic glare */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at ${glareX}% ${glareY}%, rgba(145,235,255,${glareAlpha}) 0%, rgba(124,104,255,${r2(glareAlpha * 0.34)}) 35%, transparent 65%)`,
                mixBlendMode: "screen",
              }}
            />

            <div className="relative z-10 flex items-center justify-between text-[7px] text-white/75">
              <span>Aster Pass</span>
              <span className="font-mono">042</span>
            </div>

            {/* Compass emblem */}
            <div className="relative z-10 mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-white/5">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
                  fill="rgba(224,242,255,0.9)"
                />
              </svg>
            </div>

            <div className="relative z-10">
              <div className="text-[11px] font-semibold tracking-tight">Mia Kerr</div>
              <div className="font-mono text-[7px] text-white/60">FOUNDING MEMBER</div>
            </div>
          </div>

          <StudioCursor x={68 + Math.sin(angle) * 12} y={72 + Math.cos(angle) * 8} label="3D" compact={compact} />
        </div>
      );
    }

    case "card-delete-exit": {
      const slideMax = params?.slide ?? 88;
      const rotateMax = params?.rotate ?? 4;
      const slide = easeOutCubic((p - 0.22) / 0.36);
      const collapse = easeOutCubic((p - 0.48) / 0.28);
      return (
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden p-3 select-none"
          style={{
            background: "linear-gradient(155deg, #2D4438 0%, #58725D 55%, #37463A 100%)",
          }}
        >
          {/* Phone bezel */}
          <div className="flex h-[94%] w-[64%] flex-col overflow-hidden rounded-[22px] border-[3px] border-[#111214] bg-[#F7F6F2] p-2.5 text-[#18181B]">
            <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-black/15" />
            <div className="mb-2 text-[11px] font-semibold text-neutral-900">Saved</div>

            <div className="space-y-1.5 overflow-hidden text-[7px]">
              {/* Deleting card */}
              <div
                className="rounded-lg border border-red-200 bg-white p-2 shadow-xs"
                style={{
                  transform: `translateX(${r2(slide * slideMax)}px) rotate(${r2(slide * rotateMax)}deg)`,
                  opacity: r2(1 - slide),
                  maxHeight: `${r2((1 - collapse) * 56)}px`,
                  marginBottom: `${r2((1 - collapse) * 6)}px`,
                  paddingTop: `${r2((1 - collapse) * 8)}px`,
                  paddingBottom: `${r2((1 - collapse) * 8)}px`,
                }}
              >
                <div className="font-medium text-neutral-800">
                  Why do some cities feel calm after rain?
                </div>
                <div className="mt-0.5 text-red-500">Swiping to archive</div>
              </div>

              {[
                "How do spatial transitions build trust?",
                "Notes on Japanese archival typography",
                "Spring damping ratios for touch sheets",
              ].map((q) => (
                <div
                  key={q}
                  className="rounded-lg border border-neutral-200/80 bg-white p-2 text-neutral-700"
                >
                  {q}
                </div>
              ))}
            </div>
          </div>

          <StudioCursor x={60 + slide * 18} y={40} pressing={slide > 0 && slide < 0.8} label="Exit" compact={compact} />
        </div>
      );
    }

    case "cloud-bubbles": {
      const m1 = easeOutCubic((p - 0.1) / 0.26);
      const m2 = easeOutCubic((p - 0.35) / 0.26);
      const m3 = easeOutCubic((p - 0.58) / 0.26);
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5 select-none"
          style={{
            background:
              "radial-gradient(circle at 22% 72%, rgba(255,255,255,0.75) 0%, transparent 45%), radial-gradient(circle at 75% 45%, rgba(255,255,255,0.65) 0%, transparent 42%), linear-gradient(180deg, #5A96DF 0%, #7FB3EB 55%, #9AC5F0 100%)",
          }}
        >
          <div className="mx-auto flex gap-1 rounded-full border border-white/40 bg-white/25 px-2 py-0.5 text-[7px] text-white backdrop-blur-md">
            <span className="rounded-full bg-white/40 px-1.5 font-medium text-[#153152]">
              Cirrus
            </span>
            <span>Frost</span>
            <span>Aqua</span>
            <span>Smoked</span>
          </div>

          <div className="space-y-2 text-[8px]">
            <div
              className="w-[74%] rounded-2xl border border-white/55 bg-white/30 px-2.5 py-1.5 text-[#0F2744] backdrop-blur-md"
              style={{
                opacity: 0.35 + m1 * 0.65,
                transform: `translateY(${(1 - m1) * 10}px) scale(${0.95 + m1 * 0.05})`,
              }}
            >
              Morning! Want me to plan the weekend?
            </div>
            <div
              className="ml-auto w-[46%] rounded-2xl border border-white/65 bg-white/45 px-2.5 py-1.5 text-right text-[#0F2744] backdrop-blur-md"
              style={{
                opacity: 0.25 + m2 * 0.75,
                transform: `translateY(${(1 - m2) * 10}px) scale(${0.95 + m2 * 0.05})`,
              }}
            >
              Yes please
            </div>
            <div
              className="ml-auto w-[66%] rounded-2xl border border-white/60 bg-white/40 px-2.5 py-1.5 text-right text-[#0F2744] backdrop-blur-md"
              style={{
                opacity: 0.2 + m3 * 0.8,
                transform: `translateY(${(1 - m3) * 10}px) scale(${0.95 + m3 * 0.05})`,
              }}
            >
              Somewhere quiet by the water.
            </div>
          </div>

          <div className="rounded-full border border-white/50 bg-white/25 px-3 py-1 text-[7px] text-[#0F2744]/70 backdrop-blur-md">
            Message
          </div>
          <StudioCursor x={76} y={84} label="Glass" compact={compact} />
        </div>
      );
    }

    case "shockwave-ring": {
      const radiusMax = params?.radius ?? 150;
      const wave1 = easeOutCubic(p);
      const wave2 = easeOutCubic((p - 0.14) / 0.86);
      return (
        <div className="relative h-full w-full overflow-hidden bg-[#0D0E12] p-3 text-white select-none">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 text-[7px] text-white/50">
            <span className="font-mono text-white/85">CONSOLE / TIMELINE</span>
            <span className="text-amber-400">LIVE</span>
          </div>

          <div className="mt-2.5 space-y-2 text-[8px]">
            {[
              { title: "Homepage hero re-indexed", time: "12ms" },
              { title: "Specimen poster frames verified", time: "48ms" },
              { title: "Skill CLI bundle compiled", time: "104ms" },
            ].map((row, i) => (
              <div
                key={row.title}
                className="flex items-center justify-between rounded border border-white/8 bg-white/[0.03] px-2.5 py-2"
              >
                <span className={i === 1 ? "text-white" : "text-white/65"}>{row.title}</span>
                <span className="font-mono text-[7px] text-white/40">{row.time}</span>
              </div>
            ))}
          </div>

          {/* Dual physical shockwave rings */}
          <div
            className="pointer-events-none absolute top-[54%] left-[64%] rounded-full border border-white/60"
            style={{
              width: `${r2(28 + wave1 * radiusMax)}px`,
              height: `${r2(28 + wave1 * radiusMax)}px`,
              transform: "translate(-50%, -50%)",
              opacity: r2(Math.max(0, 1 - wave1)),
              borderWidth: `${r2(Math.max(0.6, 2.2 - wave1 * 1.6))}px`,
            }}
          />
          <div
            className="pointer-events-none absolute top-[54%] left-[64%] rounded-full border border-sky-200/45"
            style={{
              width: `${r2(16 + wave2 * (radiusMax * 0.77))}px`,
              height: `${r2(16 + wave2 * (radiusMax * 0.77))}px`,
              transform: "translate(-50%, -50%)",
              opacity: r2(Math.max(0, (1 - wave2) * 0.7)),
            }}
          />
          <StudioCursor x={64} y={54} pressing={p < 0.14} label="Pulse" compact={compact} />
        </div>
      );
    }

    case "library-continuity": {
      const expand = easeOutCubic(pingPong(p));
      return (
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden p-3 select-none"
          style={{
            background: "linear-gradient(180deg, #E8E7E1 0%, #B8B59D 65%, #7F7E5C 100%)",
          }}
        >
          <div className="relative flex h-[94%] w-[64%] flex-col overflow-hidden rounded-[22px] border-[3px] border-[#111214] bg-white p-2.5 text-[#18181B]">
            <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-black/15" />
            <div className="text-[11px] font-semibold">Library</div>
            <div className="mt-1.5 space-y-1 text-[7px] text-neutral-600">
              {["Essays", "Poems", "Letters", "Field notes"].map((item) => (
                <div
                  key={item}
                  className="flex items-center justify-between border-b border-neutral-100 py-1"
                >
                  <span>{item}</span>
                  <span className="text-neutral-300">›</span>
                </div>
              ))}
            </div>

            {/* Expanding shared-element reading card */}
            <div
              className="mt-auto rounded-xl border border-neutral-200 bg-[#F6F5F0] p-2 transition-all"
              style={{
                transform: `translateY(${-expand * 22}px) scale(${1 + expand * 0.04})`,
              }}
            >
              <div className="text-[6px] uppercase tracking-wider text-neutral-400">
                Continue reading
              </div>
              <div className="mt-0.5 text-[8px] font-semibold text-neutral-900">
                Paintings that feel like summer
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-neutral-200">
                <div
                  className="h-full bg-neutral-800"
                  style={{ width: `${38 + expand * 42}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      );
    }
  }
  };

  if (!large) {
    return <>{renderScene()}</>;
  }

  const canonicalHeight = CANONICAL_STAGE_WIDTH / specimen.aspectRatio;
  const zoomFactor = hostWidth / CANONICAL_STAGE_WIDTH;

  return (
    <div ref={hostRef} className="relative h-full w-full overflow-hidden">
      <div
        style={{
          width: `${CANONICAL_STAGE_WIDTH}px`,
          height: `${r2(canonicalHeight)}px`,
          zoom: zoomFactor,
        }}
      >
        {renderScene()}
      </div>
    </div>
  );
}
