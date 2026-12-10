import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless dark Mini-Bar to Card Morph floating player: one compact bar (small cover + title/subtitle + round play button) that springs open into a vertical info card, where every layer (container size and radius, cover, text block, play button, progress track) is interpolated from ONE morph progress t in [0, 1] driven by a single 2nd-order spring in requestAnimationFrame. The cover enlarges in place instead of cross-fading, so the bar and the card read as the same object. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing floating player / download tray / AI task widget, icons, reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) what content the bar represents (audio track, download, AI task) and which extra controls belong in the expanded card, and (b) whether expanded state should be controlled or internal. Wait for my go-ahead.

1. Single-Progress Morph Geometry (all values are lerp(bar, card, t))
- Stage frame is a fixed 244x204 box; the panel is absolutely centered in it so growth is symmetric and nothing around it reflows.
- Panel: width 236 -> 212, height 56 -> 196, radius 20 -> 24, bg #262626 with inset 0 1px 0 rgba(255,255,255,0.08), overflow hidden.
- Cover (same element throughout): left 8 -> 16, top 8 -> 16, width 40 -> 180, height 40 -> 72, radius 12 -> 14; its inner icon scales 1 -> 1.7 so it grows with the cover.
- Text block (title 13px semibold #FAFAFA, subtitle 11px #8A8A8A, both truncate): left 58 -> 16, top 12 -> 98, width 116 -> 180.
- Play button (34px round, bg #FAFAFA text #141414, persists across both states): left 192 -> 89, top 11 -> 152.
- Progress track (white/10 with #FAFAFA fill, fill width animates 1s linear): left 14 -> 16, top 51 -> 138, width 208 -> 180, height 2 -> 3, opacity 0.5 -> 1.
- Secondary controls (previous, next, collapse chevron) are absolutely placed and fade in with ct = clamp((t - 0.5) / 0.5, 0, 1); set pointer-events none until ct > 0.6 and keep them out of the tab order while collapsed.

2. Spring Physics and Interaction
- Spring: stiffness 300, dampingRatio 0.8, dt clamped to 32ms, demand-driven loop that stops when settled (|target - t| < 0.0008 and |vel| < 0.004). Allow t to overshoot slightly (clamp to [-0.03, 1.05] for painting) for a soft landing.
- A transparent toggle button covers the collapsed cover + title area (aria-expanded) and is inert while expanded; a chevron button, the Escape key, and focus restore to the toggle handle collapsing.
- Write styles imperatively through refs inside the rAF paint function so React does not re-render every frame.

3. Accessibility and Reduced Motion
- Play button uses aria-pressed and a Play/Pause label swap; the cover is aria-hidden decoration.
- Under prefers-reduced-motion: reduce, set t directly to 0 or 1 with no spring and disable the progress width transition.

4. Check
- Clicking the bar grows it smoothly into a card with the cover enlarging in place and the play button gliding to the bottom center; collapsing reverses it exactly with no text wrapping or jumping.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Music, Pause, Play, SkipBack, SkipForward } from "lucide-react";

export interface MiniBarMorphProps {
  title: string;
  subtitle?: string;
  /** Optional cover content (image or icon). Falls back to a music glyph. */
  cover?: React.ReactNode;
  /** CSS background-image for the cover, e.g. a gradient or url(). */
  coverBackground?: string;
  /** Playback / task progress from 0 to 1 shown in the track. */
  progress?: number;
  /** Controlled playing state; omit to manage internally. */
  playing?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  /** Controlled expanded state; omit to manage internally. */
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  className?: string;
}

const FRAME_W = 244;
const FRAME_H = 204;
const BAR_W = 236;
const BAR_H = 56;
const CARD_W = 212;
const CARD_H = 196;

const STIFFNESS = 300;
const DAMP = 2 * Math.sqrt(STIFFNESS) * 0.8;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

export function MiniBarMorph({
  title,
  subtitle,
  cover,
  coverBackground = "linear-gradient(135deg, #4A4A4A 0%, #1E1E1E 100%)",
  progress = 0.35,
  playing,
  onPlayingChange,
  expanded,
  defaultExpanded = false,
  onExpandedChange,
  onPrevious,
  onNext,
  className = "",
}: MiniBarMorphProps) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const [internalPlaying, setInternalPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const isExpanded = expanded ?? internalExpanded;
  const isPlaying = playing ?? internalPlaying;

  const panelRef = useRef<HTMLDivElement | null>(null);
  const coverRef = useRef<HTMLDivElement | null>(null);
  const coverIconRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const playRef = useRef<HTMLButtonElement | null>(null);
  const prevRef = useRef<HTMLButtonElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const collapseRef = useRef<HTMLButtonElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  const expandedRef = useRef(isExpanded);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({ t: isExpanded ? 1 : 0, vel: 0 });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paint = useCallback((raw: number) => {
    const t = clamp(raw, -0.03, 1.05);
    const ct = clamp((t - 0.5) / 0.5, 0, 1);
    const w = lerp(BAR_W, CARD_W, t);
    const h = lerp(BAR_H, CARD_H, t);

    const panel = panelRef.current;
    if (panel) {
      panel.style.width = w.toFixed(2) + "px";
      panel.style.height = h.toFixed(2) + "px";
      panel.style.left = ((FRAME_W - w) / 2).toFixed(2) + "px";
      panel.style.top = ((FRAME_H - h) / 2).toFixed(2) + "px";
      panel.style.borderRadius = lerp(20, 24, t).toFixed(2) + "px";
    }

    const coverEl = coverRef.current;
    if (coverEl) {
      coverEl.style.left = lerp(8, 16, t).toFixed(2) + "px";
      coverEl.style.top = lerp(8, 16, t).toFixed(2) + "px";
      coverEl.style.width = lerp(40, 180, t).toFixed(2) + "px";
      coverEl.style.height = lerp(40, 72, t).toFixed(2) + "px";
      coverEl.style.borderRadius = lerp(12, 14, t).toFixed(2) + "px";
    }

    if (coverIconRef.current) {
      coverIconRef.current.style.transform = "scale(" + lerp(1, 1.7, clamp(t, 0, 1)).toFixed(3) + ")";
    }

    const text = textRef.current;
    if (text) {
      text.style.left = lerp(58, 16, t).toFixed(2) + "px";
      text.style.top = lerp(12, 98, t).toFixed(2) + "px";
      text.style.width = lerp(116, 180, t).toFixed(2) + "px";
    }

    const play = playRef.current;
    if (play) {
      play.style.left = lerp(192, 89, t).toFixed(2) + "px";
      play.style.top = lerp(11, 152, t).toFixed(2) + "px";
    }

    for (const el of [prevRef.current, nextRef.current, collapseRef.current]) {
      if (!el) continue;
      el.style.opacity = ct.toFixed(3);
      el.style.pointerEvents = ct > 0.6 ? "auto" : "none";
    }

    const track = trackRef.current;
    if (track) {
      track.style.left = lerp(14, 16, t).toFixed(2) + "px";
      track.style.top = lerp(51, 138, t).toFixed(2) + "px";
      track.style.width = lerp(208, 180, t).toFixed(2) + "px";
      track.style.height = lerp(2, 3, t).toFixed(2) + "px";
      track.style.opacity = lerp(0.5, 1, clamp(t, 0, 1)).toFixed(3);
    }
  }, []);

  useLayoutEffect(() => {
    paint(phys.current.t);
  }, [paint]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const target = expandedRef.current ? 1 : 0;
      const s = phys.current;

      if (reducedRef.current) {
        s.t = target;
        s.vel = 0;
        paint(target);
        lastTs = 0;
        return;
      }

      s.vel += ((target - s.t) * STIFFNESS - s.vel * DAMP) * dt;
      s.t += s.vel * dt;

      const settled = Math.abs(target - s.t) < 0.0008 && Math.abs(s.vel) < 0.004;
      if (settled) {
        s.t = target;
        s.vel = 0;
      }

      paint(s.t);

      if (!settled) {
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
  }, [paint]);

  useEffect(() => {
    expandedRef.current = isExpanded;
    if (reducedMotion) {
      phys.current.t = isExpanded ? 1 : 0;
      phys.current.vel = 0;
      paint(phys.current.t);
    } else {
      wakeRef.current();
    }
  }, [isExpanded, reducedMotion, paint]);

  const setOpen = useCallback(
    (next: boolean, restoreFocus = false) => {
      if (expanded === undefined) setInternalExpanded(next);
      onExpandedChange?.(next);
      if (!next && restoreFocus) {
        requestAnimationFrame(() => toggleRef.current?.focus());
      }
    },
    [expanded, onExpandedChange]
  );

  const togglePlay = useCallback(() => {
    const next = !isPlaying;
    if (playing === undefined) setInternalPlaying(next);
    onPlayingChange?.(next);
  }, [isPlaying, playing, onPlayingChange]);

  const pct = clamp(progress * 100, 0, 100);
  const sideTab = isExpanded ? 0 : -1;
  const sideBtn =
    "absolute inline-flex cursor-pointer items-center justify-center rounded-full text-[#CFCFCF] opacity-0 transition-colors duration-150 hover:text-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 motion-reduce:transition-none";

  return (
    <div
      data-expanded={isExpanded ? "true" : "false"}
      onKeyDown={(e) => {
        if (isExpanded && e.key === "Escape") {
          e.stopPropagation();
          setOpen(false, true);
        }
      }}
      className={"relative select-none " + className}
      style={{ width: FRAME_W + "px", height: FRAME_H + "px" }}
    >
      <div
        ref={panelRef}
        className="absolute overflow-hidden bg-[#262626] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        style={{
          width: BAR_W + "px",
          height: BAR_H + "px",
          left: (FRAME_W - BAR_W) / 2 + "px",
          top: (FRAME_H - BAR_H) / 2 + "px",
        }}
      >
        <div
          ref={coverRef}
          aria-hidden="true"
          className="absolute flex items-center justify-center overflow-hidden text-[#9A9A9A]"
          style={{ backgroundImage: coverBackground }}
        >
          <span ref={coverIconRef} className="inline-flex origin-center">
            {cover ?? <Music className="h-[16px] w-[16px]" strokeWidth={1.8} />}
          </span>
        </div>

        <div ref={textRef} className="pointer-events-none absolute flex flex-col gap-[2px]">
          <span className="truncate text-[13px] leading-[16px] font-semibold tracking-[-0.015em] text-[#FAFAFA]">
            {title}
          </span>
          {subtitle ? (
            <span className="truncate text-[11px] leading-[14px] text-[#8A8A8A]">{subtitle}</span>
          ) : null}
        </div>

        <div
          ref={trackRef}
          aria-hidden="true"
          className="pointer-events-none absolute overflow-hidden rounded-full bg-white/10"
        >
          <span
            className="block h-full rounded-full bg-[#FAFAFA] transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
            style={{ width: pct + "%" }}
          />
        </div>

        <button
          ref={toggleRef}
          type="button"
          tabIndex={isExpanded ? -1 : 0}
          aria-expanded={isExpanded}
          aria-label={"Open player: " + title}
          onClick={() => {
            if (!isExpanded) setOpen(true);
          }}
          className={
            "absolute top-0 left-0 h-[56px] w-[182px] rounded-l-[20px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/50 " +
            (isExpanded ? "pointer-events-none" : "cursor-pointer")
          }
        />

        <button
          ref={collapseRef}
          type="button"
          tabIndex={sideTab}
          aria-label="Collapse player"
          onClick={() => setOpen(false, true)}
          className={sideBtn + " h-[24px] w-[24px] bg-black/40"}
          style={{ left: 162, top: 22 }}
        >
          <ChevronDown className="h-[14px] w-[14px]" strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          ref={prevRef}
          type="button"
          tabIndex={sideTab}
          aria-label="Previous"
          onClick={() => onPrevious?.()}
          className={sideBtn + " h-[34px] w-[34px]"}
          style={{ left: 45, top: 152 }}
        >
          <SkipBack className="h-[15px] w-[15px] fill-current" strokeWidth={1.8} aria-hidden="true" />
        </button>

        <button
          ref={nextRef}
          type="button"
          tabIndex={sideTab}
          aria-label="Next"
          onClick={() => onNext?.()}
          className={sideBtn + " h-[34px] w-[34px]"}
          style={{ left: 133, top: 152 }}
        >
          <SkipForward className="h-[15px] w-[15px] fill-current" strokeWidth={1.8} aria-hidden="true" />
        </button>

        <button
          ref={playRef}
          type="button"
          aria-pressed={isPlaying}
          aria-label={isPlaying ? "Pause" : "Play"}
          onClick={togglePlay}
          className="absolute inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-[#FAFAFA] text-[#141414] transition-[background-color,transform] duration-150 hover:bg-[#E8E8E8] active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 motion-reduce:transition-none"
        >
          {isPlaying ? (
            <Pause className="h-[14px] w-[14px] fill-current" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Play className="ml-[1px] h-[14px] w-[14px] fill-current" strokeWidth={1.8} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}`,
};
