"use client";

import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

export interface SkeletonRevealHandle {
  /** Replay the skeleton shimmer -> staggered content reveal sequence. */
  replay: () => void;
  /** Explicitly toggle loading state (uncontrolled mode). */
  setLoading: (next: boolean) => void;
}

export interface SkeletonRevealProps {
  /** Controlled loading state. Omit to use built-in click-to-replay flow. */
  loading?: boolean;
  /** Initial uncontrolled loading state (default `false` so resting UI stays legible). */
  defaultLoading?: boolean;
  /** Duration in ms before uncontrolled replay reveals content (default `1350`). */
  loadDurationMs?: number;
  title?: string;
  meta?: string;
  /** Short body lines paired 1:1 with skeleton bars for zero layout jump. */
  lines?: readonly string[];
  /** Custom avatar node rendered in the 34x34 circular slot. */
  avatar?: React.ReactNode;
  onReplay?: () => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<SkeletonRevealHandle>;
}

const DEFAULT_LINES = [
  "Transitions now settle cleanly",
  "with zero layout shift on load.",
] as const;

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const SKELETON_EXIT_MS = 260;

function ShimmerBar({
  className = "",
  active,
  reducedMotion,
  delayMs = 0,
}: {
  className?: string;
  active: boolean;
  reducedMotion: boolean;
  delayMs?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative block overflow-hidden bg-[#E6E6E6] [--skel-sheen:rgba(255,255,255,0.68)] dark:bg-[#262626] dark:[--skel-sheen:rgba(255,255,255,0.065)] ${className}`}
    >
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--skel-sheen) 50%, transparent 100%)",
          animation:
            active && !reducedMotion
              ? `ld-skel-sweep 1550ms cubic-bezier(0.4, 0, 0.2, 1) ${delayMs}ms infinite`
              : "none",
          opacity: active && !reducedMotion ? 1 : 0,
        }}
      />
    </span>
  );
}

function DefaultAvatarMark() {
  return (
    <span
      aria-hidden="true"
      className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#E5E5E5] text-[#171717] dark:bg-[#2A2A2A] dark:text-[#EAEAEA]"
    >
      <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="none">
        <rect x="4" y="4" width="7" height="7" rx="2" fill="currentColor" opacity="0.92" />
        <rect x="13" y="4" width="7" height="7" rx="3.5" fill="currentColor" opacity="0.5" />
        <rect x="4" y="13" width="16" height="7" rx="2.5" fill="currentColor" opacity="0.72" />
      </svg>
    </span>
  );
}

export function SkeletonReveal({
  loading: controlledLoading,
  defaultLoading = false,
  loadDurationMs = 1350,
  title = "Release Notes",
  meta = "Updated 2m ago",
  lines = DEFAULT_LINES,
  avatar,
  onReplay,
  disabled = false,
  className = "",
  ref,
}: SkeletonRevealProps) {
  const [internalLoading, setInternalLoading] = useState(defaultLoading);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMsg, setLiveMsg] = useState("");
  const timerRef = useRef<number | null>(null);

  const isLoading = controlledLoading !== undefined ? controlledLoading : internalLoading;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const startReplay = useCallback(
    (announce: boolean) => {
      clearTimer();
      onReplay?.();
      if (controlledLoading !== undefined) return;
      setInternalLoading(true);
      if (announce) setLiveMsg("Loading content");
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setInternalLoading(false);
        if (announce) setLiveMsg("Content loaded");
      }, loadDurationMs);
    },
    [clearTimer, controlledLoading, loadDurationMs, onReplay]
  );

  useImperativeHandle(
    ref,
    () => ({
      replay() {
        startReplay(false);
      },
      setLoading(next: boolean) {
        clearTimer();
        if (controlledLoading === undefined) {
          setInternalLoading(next);
        }
      },
    }),
    [clearTimer, controlledLoading, startReplay]
  );

  const revealStyle = (delayMs: number): React.CSSProperties => {
    if (reducedMotion) {
      return {
        opacity: isLoading ? 0 : 1,
        transform: "none",
        filter: "none",
        transition: "none",
      };
    }
    return isLoading
      ? {
          opacity: 0,
          transform: "translate(0, 4px)",
          filter: "blur(2px)",
          transition: `opacity 160ms ease-out 0ms, transform 180ms ease-out 0ms, filter 160ms ease-out 0ms`,
        }
      : {
          opacity: 1,
          transform: "translate(0, 0)",
          filter: "blur(0px)",
          transition: `opacity 340ms ${EASE_OUT} ${delayMs}ms, transform 380ms ${EASE_OUT} ${delayMs}ms, filter 340ms ${EASE_OUT} ${delayMs}ms`,
        };
  };

  const skeletonLayerStyle: React.CSSProperties = {
    opacity: isLoading ? 1 : 0,
    transition: reducedMotion
      ? "none"
      : isLoading
        ? "opacity 160ms ease-out 0ms"
        : `opacity ${SKELETON_EXIT_MS}ms ease-out 0ms`,
  };

  const barWidths = ["w-[92%]", "w-[76%]", "w-[84%]"] as const;

  return (
    <span className="inline-flex w-full items-center justify-center select-none">
      <style>{`
        @keyframes ld-skel-sweep {
          from { transform: translate(-110%, 0); }
          to { transform: translate(110%, 0); }
        }
      `}</style>

      <button
        type="button"
        disabled={disabled}
        data-testid="skeleton-reveal"
        data-loading={isLoading ? "true" : "false"}
        aria-busy={isLoading}
        aria-label={`${title}. Click to replay loading animation.`}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          startReplay(true);
        }}
        className={`relative grid w-[262px] max-w-full rounded-[18px] bg-[#F4F4F4] p-[16px] text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:bg-[#1C1C1C] dark:focus-visible:outline-white/45 ${
          disabled
            ? "pointer-events-none"
            : "cursor-pointer transition-colors duration-150 [@media(hover:hover)]:hover:bg-[#EFEFEF] dark:[@media(hover:hover)]:hover:bg-[#202020]"
        } ${className}`}
      >
        {/* Real content layer stays mounted in flow to lock card height (zero CLS) */}
        <div
          aria-hidden={isLoading || undefined}
          className="col-start-1 row-start-1 flex flex-col"
        >
          <div className="flex items-center gap-[11px]">
            <div style={revealStyle(0)}>
              {avatar ?? <DefaultAvatarMark />}
            </div>
            <div className="min-w-0 flex-1">
              <div
                style={revealStyle(45)}
                className="truncate text-[13.5px] leading-[18px] font-medium tracking-[-0.015em] text-[#141414] dark:text-[#F2F2F2]"
              >
                {title}
              </div>
              <div
                style={revealStyle(85)}
                className="mt-[2px] truncate text-[11.5px] leading-[15px] tracking-[-0.005em] text-[#666666] dark:text-[#8F8F8F]"
              >
                {meta}
              </div>
            </div>
          </div>

          <div className="mt-[14px] flex flex-col gap-[6px]">
            {lines.map((line, i) => (
              <p
                key={i}
                style={revealStyle(125 + i * 45)}
                className="m-0 text-[12.5px] leading-[18px] tracking-[-0.01em] text-[#4A4A4A] dark:text-[#C8C8C8]"
              >
                {line}
              </p>
            ))}
          </div>
        </div>

        {/* Matching skeleton layer shares the exact same grid cell */}
        <div
          aria-hidden="true"
          className="pointer-events-none col-start-1 row-start-1 flex flex-col"
          style={skeletonLayerStyle}
        >
          <div className="flex items-center gap-[11px]">
            <ShimmerBar
              active={isLoading}
              reducedMotion={reducedMotion}
              className="h-[34px] w-[34px] shrink-0 rounded-full"
            />
            <div className="min-w-0 flex-1">
              <div className="flex h-[18px] items-center">
                <ShimmerBar
                  active={isLoading}
                  reducedMotion={reducedMotion}
                  delayMs={40}
                  className="h-[11px] w-[108px] max-w-[78%] rounded-full"
                />
              </div>
              <div className="mt-[2px] flex h-[15px] items-center">
                <ShimmerBar
                  active={isLoading}
                  reducedMotion={reducedMotion}
                  delayMs={75}
                  className="h-[9px] w-[84px] max-w-[60%] rounded-full"
                />
              </div>
            </div>
          </div>

          <div className="mt-[14px] flex flex-col gap-[6px]">
            {lines.map((_, i) => (
              <div key={i} className="flex h-[18px] items-center">
                <ShimmerBar
                  active={isLoading}
                  reducedMotion={reducedMotion}
                  delayMs={110 + i * 45}
                  className={`h-[10px] rounded-full ${barWidths[i % barWidths.length]}`}
                />
              </div>
            ))}
          </div>
        </div>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMsg}
      </span>
    </span>
  );
}
