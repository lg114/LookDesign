"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface ChapterItem {
  id: string;
  title: string;
  start: number;
}

export interface ChapterScrubBarHandle {
  previewScrub: (seconds: number | null, options?: { dragging?: boolean; snapDetent?: boolean }) => void;
  setTime: (seconds: number) => void;
  reset: () => void;
}

export interface ChapterScrubBarProps {
  duration?: number;
  chapters?: ChapterItem[];
  defaultTime?: number;
  time?: number;
  onTimeChange?: (seconds: number) => void;
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_DURATION = 220;

export const DEFAULT_CHAPTERS: ChapterItem[] = [
  { id: "intro", title: "Intro", start: 0 },
  { id: "spring", title: "Spring Physics", start: 52 },
  { id: "detents", title: "Magnetic Detents", start: 108 },
  { id: "polish", title: "Polish", start: 164 },
];

const SNAP_CAPTURE_PX = 10;
const SNAP_RELEASE_PX = 15;
const FINE_SCRUB_DY = 38;
const FINE_SCRUB_RATE = 0.35;
const GAP_PX = 3.5;

type Spring = { p: number; v: number };
type Cfg = { k: number; d: number };
const cfg = (k: number, z: number): Cfg => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  hover: cfg(420, 0.78),
  drag: cfg(480, 0.76),
  seg: cfg(460, 0.76),
  snap: cfg(560, 0.72),
  pos: cfg(540, 0.85),
  pill: cfg(480, 0.82),
  kick: cfg(640, 0.54),
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const snap = (s: Spring, v: number) => { s.p = v; s.v = 0; };
function stepSpring(s: Spring, target: number, c: Cfg, dt: number, ep: number, ev: number): boolean {
  s.v += ((target - s.p) * c.k - s.v * c.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(target - s.p) < ep && Math.abs(s.v) < ev) {
    s.p = target;
    s.v = 0;
    return false;
  }
  return true;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function getChapterIndex(chapters: ChapterItem[], sec: number): number {
  let idx = 0;
  for (let i = 0; i < chapters.length; i++) {
    if (sec >= chapters[i].start - 0.05) idx = i;
    else break;
  }
  return idx;
}

function timeToTrackPx(chapters: ChapterItem[], duration: number, sec: number, trackW: number): number {
  const n = chapters.length;
  const t = clamp(sec, 0, duration);
  if (n <= 1) return (t / duration) * trackW;
  const usable = Math.max(1, trackW - (n - 1) * GAP_PX);
  for (let i = 1; i < n; i++) {
    if (Math.abs(t - chapters[i].start) < 0.04) return (chapters[i].start / duration) * usable + (i - 0.5) * GAP_PX;
  }
  return (t / duration) * usable + getChapterIndex(chapters, t) * GAP_PX;
}

function trackPxToTime(chapters: ChapterItem[], duration: number, px: number, trackW: number): number {
  const n = chapters.length;
  const x = clamp(px, 0, trackW);
  if (n <= 1) return (x / trackW) * duration;
  const usable = Math.max(1, trackW - (n - 1) * GAP_PX);
  for (let i = 0; i < n; i++) {
    const s0 = chapters[i].start;
    const s1 = i < n - 1 ? chapters[i + 1].start : duration;
    const segL = (s0 / duration) * usable + i * GAP_PX;
    const segR = (s1 / duration) * usable + i * GAP_PX;
    if (x <= segR || i === n - 1) {
      return s0 + (segR > segL ? clamp(x - segL, 0, segR - segL) / (segR - segL) : 0) * (s1 - s0);
    }
    if (x < segR + GAP_PX) return chapters[i + 1].start;
  }
  return duration;
}

const cutCenterPx = (chapters: ChapterItem[], duration: number, cutIdx: number, trackW: number) =>
  ((chapters[cutIdx + 1]?.start ?? 0) / duration) * Math.max(1, trackW - (chapters.length - 1) * GAP_PX) +
  (cutIdx + 0.5) * GAP_PX;

const STEPPER_CLS =
  "inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A8A8A] transition-[background-color,color,transform,opacity] duration-150 active:scale-[0.9] disabled:pointer-events-none disabled:opacity-25 [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#6E6E6E] dark:[@media(hover:hover)]:hover:bg-white/[0.08] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]";

const KEYFRAMES = `@keyframes ld-scrub-ch-up{from{opacity:0;transform:translate(0,5px)}to{opacity:1;transform:translate(0,0)}}@keyframes ld-scrub-ch-dn{from{opacity:0;transform:translate(0,-5px)}to{opacity:1;transform:translate(0,0)}}@keyframes ld-scrub-pill-r{from{opacity:0;transform:translate(5px,0)}to{opacity:1;transform:translate(0,0)}}@keyframes ld-scrub-pill-l{from{opacity:0;transform:translate(-5px,0)}to{opacity:1;transform:translate(0,0)}}`;

export const ChapterScrubBar = forwardRef<ChapterScrubBarHandle, ChapterScrubBarProps>(
  function ChapterScrubBar(
    {
      duration = DEFAULT_DURATION,
      chapters = DEFAULT_CHAPTERS,
      defaultTime = 74,
      time: controlledTime,
      onTimeChange,
      disabled = false,
      className = "",
    },
    ref
  ) {
    const isControlled = controlledTime !== undefined;
    const [uncontrolledTime, setUncontrolledTime] = useState(defaultTime);
    const currentTime = isControlled ? controlledTime : uncontrolledTime;

    const [isPlaying, setIsPlaying] = useState(false);
    const [hoverTime, setHoverTime] = useState<number | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isFineScrub, setIsFineScrub] = useState(false);
    const [snappedCutIdx, setSnappedCutIdx] = useState<number | null>(null);
    const [dirs, setDirs] = useState<{ ch: 1 | -1; pill: 1 | -1 }>({ ch: 1, pill: 1 });
    const [reducedMotion, setReducedMotion] = useState(false);

    const dom = useRef({
      trackRow: null as HTMLDivElement | null,
      segs: [] as Array<HTMLDivElement | null>,
      fills: [] as Array<HTMLDivElement | null>,
      ghosts: [] as Array<HTMLDivElement | null>,
      thumb: null as HTMLDivElement | null,
      pillWrap: null as HTMLDivElement | null,
      pillCaret: null as HTMLSpanElement | null,
      pillMeasure: null as HTMLDivElement | null,
    });

    const rt = useRef({
      chapters,
      duration,
      defaultTime,
      isControlled,
      onTimeChange,
      trackW: 280,
      reduced: false,
      time: currentTime,
      hoverTime: null as number | null,
      dragging: false,
      playing: false,
      lockedCut: null as number | null,
      fine: { active: false, clientX: 0, baseSec: defaultTime },
      prevChIdx: getChapterIndex(chapters, currentTime),
      prevPillChIdx: getChapterIndex(chapters, currentTime),
      targetPillW: 156,
      pillWInit: false,
      wake: () => {},
    });

    const sp = useRef({
      hover: { p: 0, v: 0 },
      drag: { p: 0, v: 0 },
      snap: { p: 0, v: 0 },
      segBoost: chapters.map(() => ({ p: 0, v: 0 })),
      playSec: { p: clamp(currentTime, 0, duration), v: 0 },
      pillX: { p: 0, v: 0 },
      caretX: { p: 0, v: 0 },
      pillW: { p: 156, v: 0 },
      pillSnapped: false,
      kick: { p: 0, v: 0 },
    });

    const applyFrame = useCallback(() => {
      const st = sp.current;
      const d = dom.current;
      const r = rt.current;
      const trackW = Math.max(120, r.trackW);
      const hp = clamp(st.hover.p, 0, 1.08);
      const dp = clamp(st.drag.p, 0, 1.08);
      const snp = clamp(st.snap.p, 0, 1.12);
      const kick = st.kick.p;
      const baseH = 4 + hp * 4.4 + dp * 0.7;
      const playSec = clamp(st.playSec.p, 0, r.duration);
      const showGhost = r.hoverTime !== null && !r.dragging && r.hoverTime > playSec;

      for (let i = 0; i < r.chapters.length; i++) {
        const s0 = r.chapters[i].start;
        const s1 = i < r.chapters.length - 1 ? r.chapters[i + 1].start : r.duration;
        const span = Math.max(0.01, s1 - s0);
        const segEl = d.segs[i];
        if (segEl) segEl.style.height = `${(baseH + Math.max(0, st.segBoost[i]?.p ?? 0) * 2.5 * hp).toFixed(2)}px`;
        const fillEl = d.fills[i];
        if (fillEl) fillEl.style.transform = `scaleX(${clamp((playSec - s0) / span, 0, 1).toFixed(4)})`;
        const ghostEl = d.ghosts[i];
        if (ghostEl) {
          ghostEl.style.transform = `scaleX(${(showGhost ? clamp((r.hoverTime! - s0) / span, 0, 1) : 0).toFixed(4)})`;
          ghostEl.style.opacity = showGhost ? hp.toFixed(3) : "0";
        }
      }

      if (d.thumb) {
        const x = timeToTrackPx(r.chapters, r.duration, playSec, trackW);
        d.thumb.style.width = `${Math.max(4, 13 - snp * 8.5).toFixed(2)}px`;
        d.thumb.style.height = `${Math.max(4, 13 + snp * 4 + dp * 1.2).toFixed(2)}px`;
        d.thumb.style.transform = `translate(${x.toFixed(2)}px, 0px) translate(-50%, -50%) scale(${Math.max(0, hp * (1 + dp * 0.08 + kick * 0.14)).toFixed(4)})`;
        d.thumb.style.opacity = Math.min(1, hp * 1.45).toFixed(3);
      }

      const op = clamp(hp, 0, 1);
      const liftY = (1 - op) * 6 - kick * 2.4;
      if (d.pillWrap) {
        d.pillWrap.style.opacity = op.toFixed(3);
        d.pillWrap.style.width = `${Math.max(76, st.pillW.p).toFixed(2)}px`;
        d.pillWrap.style.transform = `translate(${st.pillX.p.toFixed(2)}px, ${liftY.toFixed(2)}px) translate(-50%, 0px) scale(${(0.92 + op * 0.08 + kick * 0.038).toFixed(4)})`;
      }
      if (d.pillCaret) {
        d.pillCaret.style.opacity = op.toFixed(3);
        d.pillCaret.style.transform = `translate(${st.caretX.p.toFixed(2)}px, ${liftY.toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
      }
    }, []);

    const snapAll = useCallback(() => {
      const st = sp.current;
      const r = rt.current;
      const trackW = Math.max(120, r.trackW);
      const isHovering = r.hoverTime !== null || r.dragging;
      const hoveredSeg = r.hoverTime !== null ? getChapterIndex(r.chapters, r.hoverTime) : null;

      snap(st.hover, isHovering ? 1 : 0);
      snap(st.drag, r.dragging ? 1 : 0);
      snap(st.snap, r.lockedCut !== null ? 1 : 0);
      st.segBoost.forEach((b, i) => snap(b, isHovering && hoveredSeg === i ? 1 : 0));
      snap(st.playSec, clamp(r.time, 0, r.duration));
      snap(st.kick, 0);

      const rawX = timeToTrackPx(r.chapters, r.duration, r.dragging ? r.time : (r.hoverTime ?? r.time), trackW);
      const halfW = r.targetPillW / 2;
      snap(st.pillX, clamp(rawX, halfW, trackW - halfW));
      snap(st.caretX, clamp(rawX, 12, trackW - 12));
      snap(st.pillW, r.targetPillW);
      st.pillSnapped = isHovering;
      applyFrame();
    }, [applyFrame]);

    const commitTime = (nextSec: number, immediateVisual = false) => {
      const r = rt.current;
      const clamped = clamp(nextSec, 0, r.duration);
      r.time = clamped;
      if (!r.isControlled) setUncontrolledTime(clamped);
      r.onTimeChange?.(clamped);
      if (immediateVisual) snap(sp.current.playSec, clamped);
      r.wake();
    };

    const triggerDetentKick = () => {
      if (rt.current.reduced) return;
      sp.current.kick.v = 13.5;
      rt.current.wake();
    };

    const activeChapterIdx = getChapterIndex(chapters, currentTime);
    const previewSeconds = isDragging ? currentTime : (hoverTime ?? currentTime);
    const previewChapterIdx = getChapterIndex(chapters, previewSeconds);
    const previewChapter = chapters[previewChapterIdx] ?? chapters[0];

    useLayoutEffect(() => {
      const r = rt.current;
      r.chapters = chapters;
      r.duration = duration;
      r.defaultTime = defaultTime;
      r.isControlled = isControlled;
      r.onTimeChange = onTimeChange;
      if (sp.current.segBoost.length !== chapters.length) {
        sp.current.segBoost = chapters.map((_, i) => sp.current.segBoost[i] ?? { p: 0, v: 0 });
      }
    });

    useLayoutEffect(() => {
      if (rt.current.prevChIdx !== activeChapterIdx || rt.current.prevPillChIdx !== previewChapterIdx) {
        setDirs((prev) => ({
          ch: rt.current.prevChIdx !== activeChapterIdx ? (activeChapterIdx > rt.current.prevChIdx ? 1 : -1) : prev.ch,
          pill:
            rt.current.prevPillChIdx !== previewChapterIdx
              ? previewChapterIdx > rt.current.prevPillChIdx ? 1 : -1
              : prev.pill,
        }));
        rt.current.prevChIdx = activeChapterIdx;
        rt.current.prevPillChIdx = previewChapterIdx;
      }
    }, [activeChapterIdx, previewChapterIdx]);

    useLayoutEffect(() => {
      const w = dom.current.pillMeasure?.getBoundingClientRect().width ?? 0;
      if (w > 0) {
        const nextW = Math.ceil(w) + 2;
        rt.current.targetPillW = nextW;
        if (!rt.current.pillWInit || sp.current.hover.p < 0.05) {
          rt.current.pillWInit = true;
          snap(sp.current.pillW, nextW);
        }
      }
      if (rt.current.reduced) snapAll();
      else rt.current.wake();
    }, [previewChapter.title, previewSeconds, isFineScrub, snappedCutIdx, hoverTime, isDragging, snapAll]);

    useLayoutEffect(() => {
      snapAll();
    }, [chapters, duration, snapAll]);

    useEffect(() => {
      if (isControlled) {
        rt.current.time = controlledTime;
        rt.current.wake();
      }
    }, [isControlled, controlledTime]);

    useEffect(() => {
      rt.current.playing = isPlaying;
      if (isPlaying) rt.current.wake();
    }, [isPlaying]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => {
        rt.current.reduced = mq.matches;
        setReducedMotion(mq.matches);
        if (mq.matches) snapAll();
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapAll]);

    useEffect(() => {
      const el = dom.current.trackRow;
      if (!el || typeof ResizeObserver === "undefined") return;
      const sync = () => {
        const w = el.getBoundingClientRect().width;
        if (w <= 0) return;
        rt.current.trackW = w;
        applyFrame();
      };
      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }, [applyFrame]);

    // Single demand-driven rAF engine (all springs + optional live playback; 0% CPU when idle)
    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;
      let lastUiSec = Math.floor(rt.current.time);

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = sp.current;
        const r = rt.current;
        const trackW = Math.max(120, r.trackW);

        if (r.playing && !r.dragging) {
          const nextT = r.time + dt >= r.duration ? 0 : r.time + dt;
          r.time = nextT;
          snap(st.playSec, nextT);
          const whole = Math.floor(nextT);
          if (whole !== lastUiSec) {
            lastUiSec = whole;
            if (!r.isControlled) setUncontrolledTime(nextT);
            r.onTimeChange?.(nextT);
          }
        }

        if (r.reduced) {
          snapAll();
          if (r.playing) rafId = requestAnimationFrame(tick);
          else lastTs = 0;
          return;
        }

        const hoverTarget = r.hoverTime !== null || r.dragging ? 1 : 0;
        const hoveredSeg = r.hoverTime !== null ? getChapterIndex(r.chapters, r.hoverTime) : null;

        let active = r.playing;
        if (stepSpring(st.hover, hoverTarget, SP.hover, dt, 0.002, 0.005)) active = true;
        if (stepSpring(st.drag, r.dragging ? 1 : 0, SP.drag, dt, 0.002, 0.005)) active = true;
        if (stepSpring(st.snap, r.lockedCut !== null ? 1 : 0, SP.snap, dt, 0.002, 0.005)) active = true;
        if (stepSpring(st.kick, 0, SP.kick, dt, 0.003, 0.01)) active = true;
        if ((!r.playing || r.dragging) && stepSpring(st.playSec, clamp(r.time, 0, r.duration), SP.pos, dt, 0.04, 0.15)) {
          active = true;
        }
        for (let i = 0; i < st.segBoost.length; i++) {
          if (stepSpring(st.segBoost[i], hoverTarget === 1 && hoveredSeg === i ? 1 : 0, SP.seg, dt, 0.002, 0.005)) {
            active = true;
          }
        }

        const rawX = timeToTrackPx(r.chapters, r.duration, r.dragging ? r.time : (r.hoverTime ?? r.time), trackW);
        const halfW = r.targetPillW / 2;
        const pillTargetX = clamp(rawX, halfW, trackW - halfW);
        const caretTargetX = clamp(rawX, pillTargetX - halfW + 13, pillTargetX + halfW - 13);

        if (hoverTarget === 1 && !st.pillSnapped) {
          snap(st.pillX, pillTargetX);
          snap(st.caretX, caretTargetX);
          snap(st.pillW, r.targetPillW);
          st.pillSnapped = true;
        } else {
          if (stepSpring(st.pillX, pillTargetX, SP.pill, dt, 0.05, 0.15)) active = true;
          if (stepSpring(st.caretX, caretTargetX, SP.pill, dt, 0.05, 0.15)) active = true;
          if (stepSpring(st.pillW, r.targetPillW, SP.pill, dt, 0.08, 0.2)) active = true;
        }

        if (hoverTarget === 0 && st.hover.p <= 0.015 && Math.abs(st.hover.v) < 0.04) {
          snap(st.hover, 0);
          st.pillSnapped = false;
        }
        if (!active && hoverTarget === 0) st.pillSnapped = false;

        applyFrame();
        if (active) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      const r = rt.current;
      r.wake = () => {
        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };

      if (r.playing) r.wake();
      return () => {
        r.wake = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [applyFrame, snapAll]);

    useImperativeHandle(ref, () => ({
      previewScrub: (seconds, options) => {
        const r = rt.current;
        if (seconds === null) {
          r.dragging = false;
          r.hoverTime = null;
          r.lockedCut = null;
          setIsDragging(false);
          setHoverTime(null);
          setSnappedCutIdx(null);
          setIsFineScrub(false);
          r.wake();
          return;
        }
        const clamped = clamp(seconds, 0, r.duration);
        const dragging = Boolean(options?.dragging);
        r.dragging = dragging;
        r.hoverTime = clamped;
        setIsDragging(dragging);
        setHoverTime(clamped);
        if (dragging) commitTime(clamped);
        if (options?.snapDetent) {
          const cutIdx = r.chapters.findIndex((c, i) => i > 0 && Math.abs(c.start - clamped) < 0.5) - 1;
          r.lockedCut = cutIdx >= 0 ? cutIdx : null;
          setSnappedCutIdx(r.lockedCut);
          triggerDetentKick();
        } else {
          r.lockedCut = null;
          setSnappedCutIdx(null);
        }
        r.wake();
      },
      setTime: (seconds) => commitTime(seconds),
      reset: () => {
        const r = rt.current;
        r.playing = r.dragging = r.fine.active = false;
        r.hoverTime = r.lockedCut = null;
        setIsPlaying(false);
        setIsDragging(false);
        setIsFineScrub(false);
        setHoverTime(null);
        setSnappedCutIdx(null);
        commitTime(r.defaultTime);
      },
    }), []);

    const resolvePointer = (clientX: number, clientY: number, enableSnap: boolean) => {
      const el = dom.current.trackRow;
      const r = rt.current;
      if (!el) return { sec: r.time, snappedCut: null as number | null, fine: false };
      const rect = el.getBoundingClientRect();
      const w = Math.max(1, rect.width);

      if (enableSnap && Math.abs(clientY - (rect.top + rect.height / 2)) > FINE_SCRUB_DY) {
        if (!r.fine.active) r.fine = { active: true, clientX, baseSec: r.time };
        r.lockedCut = null;
        const deltaSec = ((clientX - r.fine.clientX) / w) * duration * FINE_SCRUB_RATE;
        return { sec: clamp(r.fine.baseSec + deltaSec, 0, duration), snappedCut: null, fine: true };
      }
      r.fine.active = false;

      const rawPx = clamp(clientX - rect.left, 0, w);
      if (!enableSnap) return { sec: trackPxToTime(chapters, duration, rawPx, w), snappedCut: null, fine: false };

      if (r.lockedCut !== null) {
        const cutPx = cutCenterPx(chapters, duration, r.lockedCut, w);
        const deltaPx = rawPx - cutPx;
        if (Math.abs(deltaPx) <= SNAP_RELEASE_PX) {
          const sec =
            Math.abs(deltaPx) < 5
              ? chapters[r.lockedCut + 1].start
              : trackPxToTime(chapters, duration, cutPx + deltaPx * 0.12, w);
          return { sec, snappedCut: r.lockedCut, fine: false };
        }
        r.lockedCut = null;
      }

      for (let i = 0; i < chapters.length - 1; i++) {
        if (Math.abs(rawPx - cutCenterPx(chapters, duration, i, w)) <= SNAP_CAPTURE_PX) {
          r.lockedCut = i;
          return { sec: chapters[i + 1].start, snappedCut: i, fine: false };
        }
      }
      return { sec: trackPxToTime(chapters, duration, rawPx, w), snappedCut: null, fine: false };
    };

    const endDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
      const r = rt.current;
      if (!r.dragging) return;
      r.dragging = r.fine.active = false;
      setIsDragging(false);
      setIsFineScrub(false);
      if (r.lockedCut !== null) {
        const exact = chapters[r.lockedCut + 1]?.start;
        if (exact !== undefined) commitTime(exact);
      }
      r.lockedCut = null;
      setSnappedCutIdx(null);
      if (e?.pointerType === "touch") {
        r.hoverTime = null;
        setHoverTime(null);
      }
      r.wake();
    };

    const stepChapter = (dir: 1 | -1) => {
      if (disabled) return;
      const cur = getChapterIndex(chapters, rt.current.time);
      const next =
        dir > 0
          ? Math.min(chapters.length - 1, cur + 1)
          : rt.current.time - chapters[cur].start > 2 ? cur : Math.max(0, cur - 1);
      commitTime(chapters[next].start);
      triggerDetentKick();
    };

    const activeChapter = chapters[activeChapterIdx] ?? chapters[0];
    const renderPillContent = (animateTitle: boolean) => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {snappedCutIdx !== null ? (
          <span className="inline-flex h-[15px] items-center rounded-[4px] bg-[#141414] px-1 font-mono text-[9.5px] leading-none font-semibold text-[#FFFFFF] tabular-nums dark:bg-[#FAFAFA] dark:text-[#0A0A0A]">
            {String(previewChapterIdx + 1).padStart(2, "0")}
          </span>
        ) : null}
        <span
          key={animateTitle ? previewChapter.id : undefined}
          className="text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]"
          style={
            animateTitle && !reducedMotion
              ? { animation: `ld-scrub-pill-${dirs.pill > 0 ? "r" : "l"} 160ms cubic-bezier(0.22, 1, 0.36, 1) both` }
              : undefined
          }
        >
          {previewChapter.title}
        </span>
        <span aria-hidden="true" className="text-[11px] leading-none text-[#B0B0B0] dark:text-[#555555]">·</span>
        <span className="font-mono text-[11px] leading-none font-medium text-[#666666] tabular-nums dark:text-[#A3A3A3]">
          {formatTime(previewSeconds)}
        </span>
        {isFineScrub ? (
          <span className="rounded-[4px] bg-black/[0.06] px-1 py-[2px] text-[9.5px] leading-none font-medium text-[#575757] dark:bg-white/[0.1] dark:text-[#C8C8C8]">
            Fine
          </span>
        ) : null}
      </span>
    );

    return (
      <div className={`relative flex w-full max-w-[304px] flex-col select-none ${className}`}>
        <div ref={(el) => { dom.current.pillMeasure = el; }} aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center px-2.5 py-[6px]">
          {renderPillContent(false)}
        </div>

        <div className="relative h-[40px] w-full">
          <span ref={(el) => { dom.current.pillCaret = el; }} aria-hidden="true" style={{ opacity: 0 }} className="pointer-events-none absolute top-[25px] left-0 z-20 h-[6px] w-[6px] rounded-[1px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0" />
          <div ref={(el) => { dom.current.pillWrap = el; }} aria-hidden="true" style={{ opacity: 0 }} className="pointer-events-none absolute top-0 left-0 z-20 flex h-[29px] items-center justify-center overflow-hidden rounded-full bg-[#FFFFFF] px-2.5 ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:ring-0 dark:shadow-none">
            {renderPillContent(true)}
          </div>
        </div>

        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Playback timeline"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatTime(currentTime)}, ${activeChapter.title}`}
          onPointerDown={(e) => {
            if (disabled) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const r = rt.current;
            r.dragging = true;
            r.lockedCut = null;
            r.fine.active = false;
            setIsDragging(true);
            const { sec, snappedCut, fine } = resolvePointer(e.clientX, e.clientY, true);
            r.hoverTime = sec;
            setHoverTime(sec);
            setSnappedCutIdx(snappedCut);
            setIsFineScrub(fine);
            if (snappedCut !== null) triggerDetentKick();
            commitTime(sec);
          }}
          onPointerMove={(e) => {
            if (disabled) return;
            const r = rt.current;
            if (r.dragging) {
              const prevCut = r.lockedCut;
              const { sec, snappedCut, fine } = resolvePointer(e.clientX, e.clientY, true);
              r.hoverTime = sec;
              setHoverTime(sec);
              setIsFineScrub(fine);
              if (snappedCut !== prevCut) {
                setSnappedCutIdx(snappedCut);
                if (snappedCut !== null) triggerDetentKick();
              }
              commitTime(sec);
              return;
            }
            const { sec } = resolvePointer(e.clientX, e.clientY, false);
            r.hoverTime = sec;
            setHoverTime(sec);
            setSnappedCutIdx(null);
            r.wake();
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => {
            if (disabled || rt.current.dragging) return;
            rt.current.hoverTime = null;
            setHoverTime(null);
            setSnappedCutIdx(null);
            rt.current.wake();
          }}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === " ") { e.preventDefault(); setIsPlaying((p) => !p); }
            else if (e.key === "ArrowRight") { e.preventDefault(); if (e.shiftKey) stepChapter(1); else commitTime(rt.current.time + 5); }
            else if (e.key === "ArrowLeft") { e.preventDefault(); if (e.shiftKey) stepChapter(-1); else commitTime(rt.current.time - 5); }
            else if (e.key === "Home") { e.preventDefault(); commitTime(0); }
            else if (e.key === "End") { e.preventDefault(); commitTime(duration); }
          }}
          className="relative flex h-[28px] w-full cursor-pointer touch-none items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45"
        >
          <div ref={(el) => { dom.current.trackRow = el; }} className="relative flex w-full items-center" style={{ gap: `${GAP_PX}px` }}>
            {chapters.map((ch, idx) => {
              const end = idx < chapters.length - 1 ? chapters[idx + 1].start : duration;
              return (
                <div
                  key={ch.id}
                  ref={(el) => { dom.current.segs[idx] = el; }}
                  style={{ flexGrow: Math.max(1, end - ch.start), flexBasis: 0, height: "4px" }}
                  className="relative overflow-hidden rounded-full bg-[#E5E5E5] dark:bg-[#262626]"
                >
                  <div ref={(el) => { dom.current.ghosts[idx] = el; }} className="pointer-events-none absolute inset-0 origin-left bg-black/[0.13] dark:bg-white/[0.16]" style={{ transform: "scaleX(0)", opacity: 0 }} />
                  <div ref={(el) => { dom.current.fills[idx] = el; }} className="pointer-events-none absolute inset-0 origin-left bg-[#141414] dark:bg-[#F5F5F5]" style={{ transform: "scaleX(0)" }} />
                </div>
              );
            })}
            <div
              ref={(el) => { dom.current.thumb = el; }}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-0 z-10 rounded-full bg-[#141414] ring-[2px] ring-[#FFFFFF] transition-[box-shadow] duration-200 [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:bg-[#FFFFFF] dark:ring-[#141414] dark:[@media(hover:hover)]:group-hover:ring-[#181818]"
              style={{ width: "13px", height: "13px", opacity: 0 }}
            />
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={disabled}
              aria-label={isPlaying ? "Pause" : "Play"}
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex h-[22px] w-[22px] cursor-pointer items-center justify-center rounded-full bg-[#EFEFEF] text-[#141414] transition-[background-color,transform] duration-150 active:scale-[0.92] disabled:cursor-default [@media(hover:hover)]:hover:bg-[#E4E4E4] dark:bg-[#222222] dark:text-[#FAFAFA] dark:[@media(hover:hover)]:hover:bg-[#2D2D2D]"
            >
              {isPlaying ? (
                <svg viewBox="0 0 12 12" className="h-[10px] w-[10px]" fill="currentColor" aria-hidden="true">
                  <rect x="2.2" y="2" width="2.5" height="8" rx="0.8" />
                  <rect x="7.3" y="2" width="2.5" height="8" rx="0.8" />
                </svg>
              ) : (
                <svg viewBox="0 0 12 12" className="h-[10px] w-[10px] translate-x-[0.5px]" fill="currentColor" aria-hidden="true">
                  <path d="M3 2.15c0-.62.67-1 1.2-.68l5.55 3.35a.8.8 0 0 1 0 1.36L4.2 9.53A.79.79 0 0 1 3 8.85V2.15Z" />
                </svg>
              )}
            </button>
            <span className="font-mono text-[11px] leading-none font-medium text-[#575757] tabular-nums dark:text-[#9A9A9A]">
              {formatTime(currentTime)}
            </span>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
            <button type="button" disabled={disabled || (activeChapterIdx === 0 && currentTime < 2)} aria-label="Previous chapter" onClick={() => stepChapter(-1)} className={STEPPER_CLS}>
              <svg viewBox="0 0 12 12" className="h-[10px] w-[10px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.5 2.75 4.25 6l3.25 3.25" /></svg>
            </button>
            <div className="min-w-0 overflow-hidden text-center">
              <span
                key={activeChapter.id}
                className="inline-block truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#333333] dark:text-[#D4D4D4]"
                style={reducedMotion ? undefined : { animation: `ld-scrub-ch-${dirs.ch > 0 ? "up" : "dn"} 180ms cubic-bezier(0.22, 1, 0.36, 1) both` }}
              >
                {activeChapter.title}
              </span>
            </div>
            <button type="button" disabled={disabled || activeChapterIdx >= chapters.length - 1} aria-label="Next chapter" onClick={() => stepChapter(1)} className={STEPPER_CLS}>
              <svg viewBox="0 0 12 12" className="h-[10px] w-[10px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 2.75 7.75 6 4.5 9.25" /></svg>
            </button>
          </div>

          <span className="font-mono text-[11px] leading-none font-medium text-[#6E6E6E] tabular-nums dark:text-[#787878]">
            {formatTime(duration)}
          </span>
        </div>

        <style>{KEYFRAMES}</style>
      </div>
    );
  }
);
