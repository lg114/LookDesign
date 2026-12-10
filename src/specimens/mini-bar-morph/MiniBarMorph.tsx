"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Music, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface Track {
  title: string;
  artist: string;
  art: string;
}

const TRACKS: readonly Track[] = [
  { title: "Midnight Drift", artist: "Aurora Lane", art: "linear-gradient(135deg, #4A4A4A 0%, #1E1E1E 100%)" },
  { title: "Glass Hours", artist: "Nova Room", art: "linear-gradient(135deg, #3D4448 0%, #1B1D1F 100%)" },
  { title: "Slow Orbit", artist: "Kite Hill", art: "linear-gradient(135deg, #48433D 0%, #1F1D1B 100%)" },
] as const;

const TRACK_SEC = 204;
const START_SEC = 72;

const FRAME_W = 244;
const FRAME_H = 204;
const BAR_W = 236;
const BAR_H = 56;
const CARD_W = 212;
const CARD_H = 196;

const MORPH_STIFFNESS = 300;
const MORPH_DAMP = springDamp(MORPH_STIFFNESS, 0.8);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function MiniBarMorph({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [expanded, setExpanded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);
  const [elapsed, setElapsed] = useState(START_SEC);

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

  const expandedRef = useRef(false);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({ t: 0, vel: 0 });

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

    const cover = coverRef.current;
    if (cover) {
      cover.style.left = lerp(8, 16, t).toFixed(2) + "px";
      cover.style.top = lerp(8, 16, t).toFixed(2) + "px";
      cover.style.width = lerp(40, 180, t).toFixed(2) + "px";
      cover.style.height = lerp(40, 72, t).toFixed(2) + "px";
      cover.style.borderRadius = lerp(12, 14, t).toFixed(2) + "px";
    }

    const coverIcon = coverIconRef.current;
    if (coverIcon) {
      coverIcon.style.transform = "scale(" + lerp(1, 1.7, clamp(t, 0, 1)).toFixed(3) + ")";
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

    const sideOpacity = ct.toFixed(3);
    const sidePointer = ct > 0.6 ? "auto" : "none";
    for (const el of [prevRef.current, nextRef.current, collapseRef.current]) {
      if (!el) continue;
      el.style.opacity = sideOpacity;
      el.style.pointerEvents = sidePointer;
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

  // Single demand-driven 2nd-order spring drives every layer of the bar <-> card morph
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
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

      s.vel += ((target - s.t) * MORPH_STIFFNESS - s.vel * MORPH_DAMP) * dt;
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

  const setOpen = useCallback(
    (next: boolean, restoreFocus = false) => {
      expandedRef.current = next;
      setExpanded(next);
      if (reducedRef.current) {
        phys.current.t = next ? 1 : 0;
        phys.current.vel = 0;
        paint(phys.current.t);
      } else {
        wakeRef.current();
      }
      if (!next && restoreFocus) {
        requestAnimationFrame(() => toggleRef.current?.focus());
      }
    },
    [paint]
  );

  // Playback clock
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsed((e) => (e + 1 >= TRACK_SEC ? 0 : e + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const skip = useCallback((dir: 1 | -1) => {
    setTrackIdx((i) => (i + dir + TRACKS.length) % TRACKS.length);
    setElapsed(0);
  }, []);

  // Autonomous gallery choreography: expand -> play -> next -> collapse -> loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        expandedRef.current = false;
        setExpanded(false);
        setIsPlaying(false);
        setTrackIdx(0);
        setElapsed(START_SEC);
        phys.current = { t: 0, vel: 0 };
        paint(0);
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const clearAll = () => {
      for (const id of timers) window.clearTimeout(id);
      timers = [];
    };
    const at = (ms: number, fn: () => void) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const cycle = () => {
      clearAll();
      if (document.hidden) {
        at(900, cycle);
        return;
      }
      at(650, () => setOpen(true));
      at(1500, () => setIsPlaying(true));
      at(2800, () => skip(1));
      at(4100, () => setOpen(false));
      at(4900, () => {
        setIsPlaying(false);
        setTrackIdx(0);
        setElapsed(START_SEC);
      });
      at(5600, cycle);
    };

    cycle();
    return () => {
      cancelled = true;
      clearAll();
    };
  }, [runAutoDemo, userTookControl, setOpen, skip, paint]);

  const track = TRACKS[trackIdx];
  const pct = clamp((elapsed / TRACK_SEC) * 100, 0, 100);
  const sideTab = interactive && expanded ? 0 : -1;

  const sideBtn =
    "absolute inline-flex items-center justify-center rounded-full text-[#CFCFCF] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 motion-reduce:transition-none " +
    (interactive
      ? "cursor-pointer [@media(hover:hover)]:hover:text-[#FAFAFA]"
      : "pointer-events-none");

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
      onKeyDown={(e) => {
        if (interactive && expanded && e.key === "Escape") {
          e.stopPropagation();
          stopAutoDemo();
          setOpen(false, true);
        }
      }}
    >
      <div
        data-testid="mini-bar-morph"
        data-expanded={expanded ? "true" : "false"}
        data-playing={isPlaying ? "true" : "false"}
        data-track={track.title}
        className="relative max-w-full"
        style={{ width: FRAME_W + "px", height: FRAME_H + "px" }}
      >
        <div
          ref={panelRef}
          data-testid="mini-bar-panel"
          className="absolute overflow-hidden bg-[#262626] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          style={{ width: BAR_W + "px", height: BAR_H + "px", left: (FRAME_W - BAR_W) / 2 + "px", top: (FRAME_H - BAR_H) / 2 + "px" }}
        >
          <div
            ref={coverRef}
            aria-hidden="true"
            className="absolute flex items-center justify-center overflow-hidden text-[#9A9A9A]"
            style={{ backgroundImage: track.art }}
          >
            <span ref={coverIconRef} className="inline-flex origin-center">
              <Music className="h-[16px] w-[16px]" strokeWidth={1.8} />
            </span>
          </div>

          <div ref={textRef} className="pointer-events-none absolute flex flex-col gap-[2px]">
            <span className="truncate text-[13px] leading-[16px] font-semibold tracking-[-0.015em] text-[#FAFAFA]">
              {track.title}
            </span>
            <span className="truncate text-[11px] leading-[14px] text-[#8A8A8A]">{track.artist}</span>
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

          {/* Expand trigger covers the bar's cover + title area while collapsed */}
          <button
            ref={toggleRef}
            type="button"
            data-testid="minibar-toggle"
            disabled={!interactive}
            tabIndex={interactive && !expanded ? 0 : -1}
            aria-expanded={expanded}
            aria-label={"Open player: " + track.title}
            onClick={(e) => {
              if (!interactive || expanded) return;
              e.stopPropagation();
              stopAutoDemo();
              setOpen(true);
            }}
            className={
              "absolute top-0 left-0 h-[56px] w-[182px] rounded-l-[20px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/50 " +
              (interactive && !expanded ? "cursor-pointer" : "pointer-events-none")
            }
          />

          <button
            ref={collapseRef}
            type="button"
            data-testid="minibar-collapse"
            disabled={!interactive}
            tabIndex={sideTab}
            aria-label="Collapse player"
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              setOpen(false, true);
            }}
            className={sideBtn + " h-[24px] w-[24px] bg-black/40"}
            style={{ left: 162, top: 22 }}
          >
            <ChevronDown className="h-[14px] w-[14px]" strokeWidth={2.2} aria-hidden="true" />
          </button>

          <button
            ref={prevRef}
            type="button"
            data-testid="minibar-prev"
            disabled={!interactive}
            tabIndex={sideTab}
            aria-label="Previous track"
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              skip(-1);
            }}
            className={sideBtn + " h-[34px] w-[34px]"}
            style={{ left: 45, top: 152 }}
          >
            <SkipBack className="h-[15px] w-[15px] fill-current" strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            ref={nextRef}
            type="button"
            data-testid="minibar-next"
            disabled={!interactive}
            tabIndex={sideTab}
            aria-label="Next track"
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              skip(1);
            }}
            className={sideBtn + " h-[34px] w-[34px]"}
            style={{ left: 133, top: 152 }}
          >
            <SkipForward className="h-[15px] w-[15px] fill-current" strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            ref={playRef}
            type="button"
            data-testid="minibar-play"
            disabled={!interactive}
            aria-pressed={isPlaying}
            aria-label={isPlaying ? "Pause" : "Play"}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              setIsPlaying((p) => !p);
            }}
            className={
              "absolute inline-flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#FAFAFA] text-[#141414] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 motion-reduce:transition-none " +
              (interactive
                ? "cursor-pointer active:scale-[0.92] [@media(hover:hover)]:hover:bg-[#E8E8E8]"
                : "pointer-events-none")
            }
          >
            {isPlaying ? (
              <Pause className="h-[14px] w-[14px] fill-current" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Play className="ml-[1px] h-[14px] w-[14px] fill-current" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
