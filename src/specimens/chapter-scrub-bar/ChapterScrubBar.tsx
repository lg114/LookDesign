"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface ChapterItem {
  id: string;
  title: string;
  /** Chapter start time in seconds (first chapter starts at 0). */
  start: number;
}

export interface ChapterScrubBarHandle {
  /** Programmatically preview hovering/scrubbing at a specific time (seconds) without stealing focus. */
  previewScrub: (seconds: number | null, options?: { dragging?: boolean; snapDetent?: boolean }) => void;
  /** Commit the current time (seconds). */
  setTime: (seconds: number) => void;
  /** Reset back to resting state. */
  reset: () => void;
}

export interface ChapterScrubBarProps {
  /** Total media duration in seconds (default `220` = `03:40`). */
  duration?: number;
  /** Ordered chapters starting at `0`. */
  chapters?: ChapterItem[];
  /** Initial elapsed time in seconds (default `74` = `01:14`). */
  defaultTime?: number;
  /** Controlled elapsed time in seconds. */
  time?: number;
  /** Called continuously while scrubbing or playing. */
  onTimeChange?: (seconds: number) => void;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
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

// 2nd-order spring tuning
const HOVER_K = 420;
const HOVER_DAMP = 2 * Math.sqrt(HOVER_K) * 0.78;
const DRAG_K = 480;
const DRAG_DAMP = 2 * Math.sqrt(DRAG_K) * 0.76;
const SEG_K = 460;
const SEG_DAMP = 2 * Math.sqrt(SEG_K) * 0.76;
const SNAP_MORPH_K = 560;
const SNAP_MORPH_DAMP = 2 * Math.sqrt(SNAP_MORPH_K) * 0.72;
const POS_K = 540;
const POS_DAMP = 2 * Math.sqrt(POS_K) * 0.85;
const PILL_K = 480;
const PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.82;
const KICK_K = 640;
const KICK_DAMP = 2 * Math.sqrt(KICK_K) * 0.54;

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getChapterIndex(chapters: ChapterItem[], sec: number): number {
  let idx = 0;
  for (let i = 0; i < chapters.length; i++) {
    if (sec >= chapters[i].start - 0.05) idx = i;
    else break;
  }
  return idx;
}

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
    const [chapterSlideDir, setChapterSlideDir] = useState<1 | -1>(1);
    const [pillChapterDir, setPillChapterDir] = useState<1 | -1>(1);
    const [reducedMotion, setReducedMotion] = useState(false);

    const rootRef = useRef<HTMLDivElement | null>(null);
    const trackRowRef = useRef<HTMLDivElement | null>(null);
    const segRefs = useRef<Array<HTMLDivElement | null>>([]);
    const fillRefs = useRef<Array<HTMLDivElement | null>>([]);
    const ghostRefs = useRef<Array<HTMLDivElement | null>>([]);
    const thumbRef = useRef<HTMLDivElement | null>(null);
    const pillWrapRef = useRef<HTMLDivElement | null>(null);
    const pillCaretRef = useRef<HTMLSpanElement | null>(null);
    const pillMeasureRef = useRef<HTMLDivElement | null>(null);

    const trackWRef = useRef(280);
    const reducedRef = useRef(false);
    const timeRef = useRef(currentTime);
    const hoverTimeRef = useRef<number | null>(null);
    const draggingRef = useRef(false);
    const playingRef = useRef(false);
    const lockedCutRef = useRef<number | null>(null);
    const fineAnchorRef = useRef<{ active: boolean; clientX: number; baseSec: number }>({
      active: false,
      clientX: 0,
      baseSec: defaultTime,
    });
    const prevChapterIdxRef = useRef(getChapterIndex(chapters, currentTime));
    const prevPillChIdxRef = useRef(getChapterIndex(chapters, currentTime));
    const targetPillWRef = useRef(156);
    const pillWInitRef = useRef(false);

    const springsRef = useRef({
      hoverP: 0,
      vHoverP: 0,
      dragP: 0,
      vDragP: 0,
      snapP: 0,
      vSnapP: 0,
      segBoost: Array.from({ length: chapters.length }, () => ({ p: 0, v: 0 })),
      playSec: Math.max(0, Math.min(duration, currentTime)),
      vPlaySec: 0,
      pillX: 0,
      vPillX: 0,
      caretX: 0,
      vCaretX: 0,
      pillW: 156,
      vPillW: 0,
      pillSnapped: false,
      kick: 0,
      vKick: 0,
    });

    if (springsRef.current.segBoost.length !== chapters.length) {
      springsRef.current.segBoost = Array.from({ length: chapters.length }, (_, i) => {
        return springsRef.current.segBoost[i] ?? { p: 0, v: 0 };
      });
    }

    const wakeRef = useRef<() => void>(() => {});

    // Exact gap-aware mapping between timeline seconds and track pixel X
    const timeToTrackPx = useCallback(
      (sec: number, trackW: number): number => {
        const n = chapters.length;
        const clamped = Math.max(0, Math.min(duration, sec));
        if (n <= 1) return (clamped / duration) * trackW;
        const usableW = Math.max(1, trackW - (n - 1) * GAP_PX);

        // If right on an interior chapter boundary, place dead-center in the chapter gap
        for (let i = 1; i < n; i++) {
          if (Math.abs(clamped - chapters[i].start) < 0.04) {
            return (chapters[i].start / duration) * usableW + (i - 0.5) * GAP_PX;
          }
        }

        const idx = getChapterIndex(chapters, clamped);
        return (clamped / duration) * usableW + idx * GAP_PX;
      },
      [chapters, duration]
    );

    const trackPxToTime = useCallback(
      (px: number, trackW: number): number => {
        const n = chapters.length;
        const clampedPx = Math.max(0, Math.min(trackW, px));
        if (n <= 1) return (clampedPx / trackW) * duration;
        const usableW = Math.max(1, trackW - (n - 1) * GAP_PX);

        for (let i = 0; i < n; i++) {
          const s0 = chapters[i].start;
          const s1 = i < n - 1 ? chapters[i + 1].start : duration;
          const segLeft = (s0 / duration) * usableW + i * GAP_PX;
          const segRight = (s1 / duration) * usableW + i * GAP_PX;

          if (clampedPx <= segRight || i === n - 1) {
            const localPx = Math.max(0, Math.min(segRight - segLeft, clampedPx - segLeft));
            const frac = segRight > segLeft ? localPx / (segRight - segLeft) : 0;
            return s0 + frac * (s1 - s0);
          }
          // Inside the 3.5px gap after segment i -> map smoothly to the next chapter start
          if (clampedPx < segRight + GAP_PX) {
            return chapters[i + 1].start;
          }
        }
        return duration;
      },
      [chapters, duration]
    );

    const getCutCenterPx = useCallback(
      (cutIdx: number, trackW: number): number => {
        const n = chapters.length;
        const usableW = Math.max(1, trackW - (n - 1) * GAP_PX);
        const startSec = chapters[cutIdx + 1]?.start ?? 0;
        return (startSec / duration) * usableW + (cutIdx + 0.5) * GAP_PX;
      },
      [chapters, duration]
    );

    const commitTime = useCallback(
      (nextSec: number, immediateVisual = false) => {
        const clamped = Math.max(0, Math.min(duration, nextSec));
        timeRef.current = clamped;
        if (!isControlled) setUncontrolledTime(clamped);
        onTimeChange?.(clamped);
        if (immediateVisual) {
          springsRef.current.playSec = clamped;
          springsRef.current.vPlaySec = 0;
        }
        wakeRef.current();
      },
      [duration, isControlled, onTimeChange]
    );

    const triggerDetentKick = useCallback(() => {
      if (reducedRef.current) return;
      springsRef.current.vKick = 13.5;
      wakeRef.current();
    }, []);

    const applyFrame = useCallback(() => {
      const st = springsRef.current;
      const trackW = Math.max(120, trackWRef.current);
      const hp = Math.max(0, Math.min(1.08, st.hoverP));
      const dp = Math.max(0, Math.min(1.08, st.dragP));
      const sp = Math.max(0, Math.min(1.12, st.snapP));
      const kick = st.kick;

      const baseH = 4 + hp * 4.4 + dp * 0.7;
      const playSec = Math.max(0, Math.min(duration, st.playSec));
      const hoverSec = hoverTimeRef.current;

      for (let i = 0; i < chapters.length; i++) {
        const segStart = chapters[i].start;
        const segEnd = i < chapters.length - 1 ? chapters[i + 1].start : duration;
        const segSpan = Math.max(0.01, segEnd - segStart);

        const segEl = segRefs.current[i];
        const boost = Math.max(0, st.segBoost[i]?.p ?? 0);
        if (segEl) {
          const h = baseH + boost * 2.5 * hp;
          segEl.style.height = `${h.toFixed(2)}px`;
        }

        const fillEl = fillRefs.current[i];
        if (fillEl) {
          const localFill = Math.max(0, Math.min(1, (playSec - segStart) / segSpan));
          fillEl.style.transform = `scaleX(${localFill.toFixed(4)})`;
        }

        const ghostEl = ghostRefs.current[i];
        if (ghostEl) {
          const showGhost = hoverSec !== null && !draggingRef.current && hoverSec > playSec;
          const localGhost = showGhost
            ? Math.max(0, Math.min(1, (hoverSec - segStart) / segSpan))
            : 0;
          ghostEl.style.transform = `scaleX(${localGhost.toFixed(4)})`;
          ghostEl.style.opacity = showGhost ? hp.toFixed(3) : "0";
        }
      }

      // Playhead thumb morphs smoothly from 13x13 circle into a crisp 4.5x17 magnetic detent needle when snapped!
      const thumbEl = thumbRef.current;
      if (thumbEl) {
        const x = timeToTrackPx(playSec, trackW);
        const w = 13 - sp * 8.5;
        const h = 13 + sp * 4 + dp * 1.2;
        const scale = Math.max(0, hp * (1 + dp * 0.08 + kick * 0.14));
        thumbEl.style.width = `${Math.max(4, w).toFixed(2)}px`;
        thumbEl.style.height = `${Math.max(4, h).toFixed(2)}px`;
        thumbEl.style.transform = `translate(${x.toFixed(2)}px, 0px) translate(-50%, -50%) scale(${scale.toFixed(4)})`;
        thumbEl.style.opacity = Math.min(1, hp * 1.45).toFixed(3);
      }

      const pillEl = pillWrapRef.current;
      if (pillEl) {
        const op = Math.max(0, Math.min(1, hp));
        const liftY = (1 - op) * 6 - kick * 2.4;
        const pillScale = 0.92 + op * 0.08 + kick * 0.038;
        pillEl.style.opacity = op.toFixed(3);
        pillEl.style.width = `${Math.max(76, st.pillW).toFixed(2)}px`;
        pillEl.style.transform = `translate(${st.pillX.toFixed(2)}px, ${liftY.toFixed(2)}px) translate(-50%, 0px) scale(${pillScale.toFixed(4)})`;
      }

      const caretEl = pillCaretRef.current;
      if (caretEl) {
        const op = Math.max(0, Math.min(1, hp));
        const liftY = (1 - op) * 6 - kick * 2.4;
        caretEl.style.opacity = op.toFixed(3);
        caretEl.style.transform = `translate(${st.caretX.toFixed(2)}px, ${liftY.toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
      }
    }, [chapters, duration, timeToTrackPx]);

    const snapAll = useCallback(() => {
      const st = springsRef.current;
      const trackW = Math.max(120, trackWRef.current);
      const isHovering = hoverTimeRef.current !== null || draggingRef.current;
      const hoveredSeg =
        hoverTimeRef.current !== null ? getChapterIndex(chapters, hoverTimeRef.current) : null;

      st.hoverP = isHovering ? 1 : 0;
      st.vHoverP = 0;
      st.dragP = draggingRef.current ? 1 : 0;
      st.vDragP = 0;
      st.snapP = lockedCutRef.current !== null ? 1 : 0;
      st.vSnapP = 0;
      for (let i = 0; i < st.segBoost.length; i++) {
        st.segBoost[i].p = isHovering && hoveredSeg === i ? 1 : 0;
        st.segBoost[i].v = 0;
      }
      st.playSec = Math.max(0, Math.min(duration, timeRef.current));
      st.vPlaySec = 0;
      st.kick = 0;
      st.vKick = 0;

      const focusTime = draggingRef.current
        ? timeRef.current
        : (hoverTimeRef.current ?? timeRef.current);
      const rawX = timeToTrackPx(focusTime, trackW);
      const halfW = targetPillWRef.current / 2;
      st.pillX = Math.max(halfW, Math.min(trackW - halfW, rawX));
      st.vPillX = 0;
      st.caretX = Math.max(12, Math.min(trackW - 12, rawX));
      st.vCaretX = 0;
      st.pillW = targetPillWRef.current;
      st.vPillW = 0;
      st.pillSnapped = isHovering;
      applyFrame();
    }, [chapters, duration, timeToTrackPx, applyFrame]);

    useEffect(() => {
      if (isControlled) {
        timeRef.current = controlledTime;
        wakeRef.current();
      }
    }, [isControlled, controlledTime]);

    useEffect(() => {
      if (typeof window === "undefined") return;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => {
        reducedRef.current = mq.matches;
        setReducedMotion(mq.matches);
        if (mq.matches) snapAll();
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapAll]);

    useEffect(() => {
      const el = trackRowRef.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      const sync = () => {
        const w = el.getBoundingClientRect().width;
        if (w <= 0) return;
        trackWRef.current = w;
        applyFrame();
      };
      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }, [applyFrame]);

    const activeChapterIdx = getChapterIndex(chapters, currentTime);
    useLayoutEffect(() => {
      if (prevChapterIdxRef.current !== activeChapterIdx) {
        setChapterSlideDir(activeChapterIdx > prevChapterIdxRef.current ? 1 : -1);
        prevChapterIdxRef.current = activeChapterIdx;
      }
    }, [activeChapterIdx]);

    const previewSeconds = isDragging ? currentTime : (hoverTime ?? currentTime);
    const previewChapterIdx = getChapterIndex(chapters, previewSeconds);
    const previewChapter = chapters[previewChapterIdx] ?? chapters[0];

    useLayoutEffect(() => {
      if (prevPillChIdxRef.current !== previewChapterIdx) {
        setPillChapterDir(previewChapterIdx > prevPillChIdxRef.current ? 1 : -1);
        prevPillChIdxRef.current = previewChapterIdx;
      }
    }, [previewChapterIdx]);

    useLayoutEffect(() => {
      const mEl = pillMeasureRef.current;
      if (mEl) {
        const w = mEl.getBoundingClientRect().width;
        if (w > 0) {
          const nextW = Math.ceil(w) + 2;
          targetPillWRef.current = nextW;
          if (!pillWInitRef.current || springsRef.current.hoverP < 0.05) {
            pillWInitRef.current = true;
            springsRef.current.pillW = nextW;
            springsRef.current.vPillW = 0;
          }
        }
      }
      if (reducedRef.current) {
        snapAll();
      } else {
        wakeRef.current();
      }
    }, [previewChapter.title, previewSeconds, isFineScrub, snappedCutIdx, hoverTime, isDragging, snapAll]);

    useLayoutEffect(() => {
      snapAll();
    }, [snapAll]);

    // Single demand-driven rAF engine (all springs + optional live playback; 0% CPU when idle)
    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;
      let lastUiSec = Math.floor(timeRef.current);

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;

        const st = springsRef.current;
        const trackW = Math.max(120, trackWRef.current);

        if (playingRef.current && !draggingRef.current) {
          let nextT = timeRef.current + dt;
          if (nextT >= duration) nextT = 0;
          timeRef.current = nextT;
          st.playSec = nextT;
          st.vPlaySec = 0;
          const whole = Math.floor(nextT);
          if (whole !== lastUiSec) {
            lastUiSec = whole;
            if (!isControlled) setUncontrolledTime(nextT);
            onTimeChange?.(nextT);
          }
        }

        if (reducedRef.current) {
          snapAll();
          if (playingRef.current) rafId = requestAnimationFrame(tick);
          else lastTs = 0;
          return;
        }

        const hoverTarget = hoverTimeRef.current !== null || draggingRef.current ? 1 : 0;
        const dragTarget = draggingRef.current ? 1 : 0;
        const snapTarget = lockedCutRef.current !== null ? 1 : 0;
        const playTarget = Math.max(0, Math.min(duration, timeRef.current));
        const hoveredSeg =
          hoverTimeRef.current !== null ? getChapterIndex(chapters, hoverTimeRef.current) : null;

        st.vHoverP += ((hoverTarget - st.hoverP) * HOVER_K - st.vHoverP * HOVER_DAMP) * dt;
        st.hoverP += st.vHoverP * dt;

        st.vDragP += ((dragTarget - st.dragP) * DRAG_K - st.vDragP * DRAG_DAMP) * dt;
        st.dragP += st.vDragP * dt;

        st.vSnapP += ((snapTarget - st.snapP) * SNAP_MORPH_K - st.vSnapP * SNAP_MORPH_DAMP) * dt;
        st.snapP += st.vSnapP * dt;

        let segsSettled = true;
        for (let i = 0; i < st.segBoost.length; i++) {
          const b = st.segBoost[i];
          const targetB = hoverTarget === 1 && hoveredSeg === i ? 1 : 0;
          b.v += ((targetB - b.p) * SEG_K - b.v * SEG_DAMP) * dt;
          b.p += b.v * dt;
          if (Math.abs(targetB - b.p) > 0.002 || Math.abs(b.v) > 0.005) {
            segsSettled = false;
          }
        }

        if (!playingRef.current || draggingRef.current) {
          st.vPlaySec += ((playTarget - st.playSec) * POS_K - st.vPlaySec * POS_DAMP) * dt;
          st.playSec += st.vPlaySec * dt;
        }

        st.vKick += ((0 - st.kick) * KICK_K - st.vKick * KICK_DAMP) * dt;
        st.kick += st.vKick * dt;

        const focusTime = draggingRef.current
          ? timeRef.current
          : (hoverTimeRef.current ?? timeRef.current);
        const rawX = timeToTrackPx(focusTime, trackW);
        const pillTargetW = targetPillWRef.current;
        const halfW = pillTargetW / 2;
        const pillTargetX = Math.max(halfW, Math.min(trackW - halfW, rawX));
        const caretMin = pillTargetX - halfW + 13;
        const caretMax = pillTargetX + halfW - 13;
        const caretTargetX = Math.max(caretMin, Math.min(caretMax, rawX));

        if (hoverTarget === 1 && !st.pillSnapped) {
          st.pillX = pillTargetX;
          st.vPillX = 0;
          st.caretX = caretTargetX;
          st.vCaretX = 0;
          st.pillW = pillTargetW;
          st.vPillW = 0;
          st.pillSnapped = true;
        } else {
          st.vPillX += ((pillTargetX - st.pillX) * PILL_K - st.vPillX * PILL_DAMP) * dt;
          st.pillX += st.vPillX * dt;
          st.vCaretX += ((caretTargetX - st.caretX) * PILL_K - st.vCaretX * PILL_DAMP) * dt;
          st.caretX += st.vCaretX * dt;
          st.vPillW += ((pillTargetW - st.pillW) * PILL_K - st.vPillW * PILL_DAMP) * dt;
          st.pillW += st.vPillW * dt;
        }

        if (hoverTarget === 0 && st.hoverP <= 0.015 && Math.abs(st.vHoverP) < 0.04) {
          st.hoverP = 0;
          st.vHoverP = 0;
          st.pillSnapped = false;
        }

        const settled =
          !playingRef.current &&
          segsSettled &&
          Math.abs(hoverTarget - st.hoverP) < 0.002 &&
          Math.abs(st.vHoverP) < 0.005 &&
          Math.abs(dragTarget - st.dragP) < 0.002 &&
          Math.abs(st.vDragP) < 0.005 &&
          Math.abs(snapTarget - st.snapP) < 0.002 &&
          Math.abs(st.vSnapP) < 0.005 &&
          Math.abs(playTarget - st.playSec) < 0.04 &&
          Math.abs(st.vPlaySec) < 0.15 &&
          Math.abs(st.kick) < 0.003 &&
          Math.abs(st.vKick) < 0.01 &&
          Math.abs(pillTargetX - st.pillX) < 0.05 &&
          Math.abs(st.vPillX) < 0.15 &&
          Math.abs(caretTargetX - st.caretX) < 0.05 &&
          Math.abs(st.vCaretX) < 0.15 &&
          Math.abs(pillTargetW - st.pillW) < 0.08 &&
          Math.abs(st.vPillW) < 0.2;

        if (settled) {
          st.hoverP = hoverTarget;
          st.vHoverP = 0;
          st.dragP = dragTarget;
          st.vDragP = 0;
          st.snapP = snapTarget;
          st.vSnapP = 0;
          for (let i = 0; i < st.segBoost.length; i++) {
            st.segBoost[i].p = hoverTarget === 1 && hoveredSeg === i ? 1 : 0;
            st.segBoost[i].v = 0;
          }
          st.playSec = playTarget;
          st.vPlaySec = 0;
          st.kick = 0;
          st.vKick = 0;
          if (hoverTarget === 1) {
            st.pillX = pillTargetX;
            st.vPillX = 0;
            st.caretX = caretTargetX;
            st.vCaretX = 0;
            st.pillW = pillTargetW;
            st.vPillW = 0;
          } else {
            st.pillSnapped = false;
          }
        }

        applyFrame();
        if (!settled) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      wakeRef.current = () => {
        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };

      if (playingRef.current) wakeRef.current();

      return () => {
        wakeRef.current = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [chapters, duration, isControlled, onTimeChange, timeToTrackPx, applyFrame, snapAll]);

    useEffect(() => {
      playingRef.current = isPlaying;
      if (isPlaying) wakeRef.current();
    }, [isPlaying]);

    // Convert pointer coordinates into exact scrubbed seconds with magnetic chapter snapping & fine vertical scrub
    const resolvePointer = useCallback(
      (clientX: number, clientY: number, enableSnap: boolean) => {
        const el = trackRowRef.current;
        if (!el) return { sec: timeRef.current, snappedCut: null as number | null, fine: false };
        const rect = el.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const centerY = rect.top + rect.height / 2;
        const dy = Math.abs(clientY - centerY);

        // Apple-style vertical fine-precision scrubbing when pulling >38px away from the rail
        if (enableSnap && dy > FINE_SCRUB_DY) {
          if (!fineAnchorRef.current.active) {
            fineAnchorRef.current = { active: true, clientX, baseSec: timeRef.current };
          }
          lockedCutRef.current = null;
          const dxPx = clientX - fineAnchorRef.current.clientX;
          const deltaSec = (dxPx / w) * duration * FINE_SCRUB_RATE;
          const nextSec = Math.max(0, Math.min(duration, fineAnchorRef.current.baseSec + deltaSec));
          return { sec: nextSec, snappedCut: null as number | null, fine: true };
        }
        if (fineAnchorRef.current.active) {
          fineAnchorRef.current.active = false;
        }

        const rawPx = Math.max(0, Math.min(w, clientX - rect.left));
        if (!enableSnap) {
          return { sec: trackPxToTime(rawPx, w), snappedCut: null as number | null, fine: false };
        }

        const cutCount = Math.max(0, chapters.length - 1);
        if (lockedCutRef.current !== null) {
          const cutIdx = lockedCutRef.current;
          const cutPx = getCutCenterPx(cutIdx, w);
          const deltaPx = rawPx - cutPx;
          if (Math.abs(deltaPx) <= SNAP_RELEASE_PX) {
            const resistedPx = cutPx + deltaPx * 0.12;
            const exactStart = chapters[cutIdx + 1].start;
            // Stay visually anchored right on the chapter cut with gentle tension
            const microSec = trackPxToTime(resistedPx, w);
            return {
              sec: Math.abs(deltaPx) < 5 ? exactStart : microSec,
              snappedCut: cutIdx,
              fine: false,
            };
          }
          lockedCutRef.current = null;
        }

        for (let i = 0; i < cutCount; i++) {
          const cutPx = getCutCenterPx(i, w);
          if (Math.abs(rawPx - cutPx) <= SNAP_CAPTURE_PX) {
            lockedCutRef.current = i;
            return {
              sec: chapters[i + 1].start,
              snappedCut: i,
              fine: false,
            };
          }
        }

        return { sec: trackPxToTime(rawPx, w), snappedCut: null as number | null, fine: false };
      },
      [chapters, duration, getCutCenterPx, trackPxToTime]
    );

    const handlePointerDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (disabled) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        setIsDragging(true);
        lockedCutRef.current = null;
        fineAnchorRef.current.active = false;
        setIsFineScrub(false);

        const { sec, snappedCut, fine } = resolvePointer(e.clientX, e.clientY, true);
        hoverTimeRef.current = sec;
        setHoverTime(sec);
        setSnappedCutIdx(snappedCut);
        setIsFineScrub(fine);
        if (snappedCut !== null) triggerDetentKick();
        commitTime(sec, false);
      },
      [disabled, resolvePointer, triggerDetentKick, commitTime]
    );

    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (disabled) return;
        if (draggingRef.current) {
          const prevCut = lockedCutRef.current;
          const { sec, snappedCut, fine } = resolvePointer(e.clientX, e.clientY, true);
          hoverTimeRef.current = sec;
          setHoverTime(sec);
          setIsFineScrub(fine);
          if (snappedCut !== prevCut) {
            setSnappedCutIdx(snappedCut);
            if (snappedCut !== null) triggerDetentKick();
          }
          commitTime(sec, false);
          return;
        }

        const { sec } = resolvePointer(e.clientX, e.clientY, false);
        hoverTimeRef.current = sec;
        setHoverTime(sec);
        setSnappedCutIdx(null);
        wakeRef.current();
      },
      [disabled, resolvePointer, triggerDetentKick, commitTime]
    );

    const endDrag = useCallback(
      (e?: React.PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        setIsDragging(false);
        fineAnchorRef.current.active = false;
        setIsFineScrub(false);
        if (lockedCutRef.current !== null) {
          const exact = chapters[lockedCutRef.current + 1]?.start;
          if (exact !== undefined) commitTime(exact, false);
        }
        lockedCutRef.current = null;
        setSnappedCutIdx(null);
        if (e && e.pointerType === "touch") {
          hoverTimeRef.current = null;
          setHoverTime(null);
        }
        wakeRef.current();
      },
      [chapters, commitTime]
    );

    const handlePointerLeave = useCallback(() => {
      if (disabled || draggingRef.current) return;
      hoverTimeRef.current = null;
      setHoverTime(null);
      setSnappedCutIdx(null);
      wakeRef.current();
    }, [disabled]);

    const stepChapter = useCallback(
      (dir: 1 | -1) => {
        if (disabled) return;
        const cur = getChapterIndex(chapters, timeRef.current);
        const nextIdx =
          dir > 0
            ? Math.min(chapters.length - 1, cur + 1)
            : timeRef.current - chapters[cur].start > 2
              ? cur
              : Math.max(0, cur - 1);
        commitTime(chapters[nextIdx].start, false);
        triggerDetentKick();
      },
      [disabled, chapters, commitTime, triggerDetentKick]
    );

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled) return;
        if (e.key === " ") {
          e.preventDefault();
          setIsPlaying((p) => !p);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          if (e.shiftKey) stepChapter(1);
          else commitTime(timeRef.current + 5);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          if (e.shiftKey) stepChapter(-1);
          else commitTime(timeRef.current - 5);
        } else if (e.key === "Home") {
          e.preventDefault();
          commitTime(0);
        } else if (e.key === "End") {
          e.preventDefault();
          commitTime(duration);
        }
      },
      [disabled, duration, commitTime, stepChapter]
    );

    useImperativeHandle(
      ref,
      () => ({
        previewScrub: (seconds, options) => {
          if (seconds === null) {
            draggingRef.current = false;
            setIsDragging(false);
            hoverTimeRef.current = null;
            setHoverTime(null);
            lockedCutRef.current = null;
            setSnappedCutIdx(null);
            setIsFineScrub(false);
            wakeRef.current();
            return;
          }
          const clamped = Math.max(0, Math.min(duration, seconds));
          const dragging = Boolean(options?.dragging);
          draggingRef.current = dragging;
          setIsDragging(dragging);
          hoverTimeRef.current = clamped;
          setHoverTime(clamped);
          if (dragging) commitTime(clamped, false);
          if (options?.snapDetent) {
            const cutIdx =
              chapters.findIndex((c, i) => i > 0 && Math.abs(c.start - clamped) < 0.5) - 1;
            lockedCutRef.current = cutIdx >= 0 ? cutIdx : null;
            setSnappedCutIdx(cutIdx >= 0 ? cutIdx : null);
            triggerDetentKick();
          } else {
            lockedCutRef.current = null;
            setSnappedCutIdx(null);
          }
          wakeRef.current();
        },
        setTime: (seconds) => commitTime(seconds, false),
        reset: () => {
          setIsPlaying(false);
          playingRef.current = false;
          draggingRef.current = false;
          setIsDragging(false);
          setIsFineScrub(false);
          fineAnchorRef.current.active = false;
          hoverTimeRef.current = null;
          setHoverTime(null);
          lockedCutRef.current = null;
          setSnappedCutIdx(null);
          commitTime(defaultTime, false);
        },
      }),
      [duration, chapters, defaultTime, commitTime, triggerDetentKick]
    );

    const activeChapter = chapters[activeChapterIdx] ?? chapters[0];
    const isSnappedNow = snappedCutIdx !== null;

    const renderPillContent = (animateTitle: boolean) => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {isSnappedNow ? (
          <span className="inline-flex h-[15px] items-center rounded-[4px] bg-[#141414] px-1 font-mono text-[9.5px] leading-none font-semibold text-[#FFFFFF] tabular-nums dark:bg-[#FAFAFA] dark:text-[#0A0A0A]">
            {String(previewChapterIdx + 1).padStart(2, "0")}
          </span>
        ) : null}
        <span
          key={animateTitle ? previewChapter.id : undefined}
          className="text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]"
          style={
            animateTitle && !reducedMotion
              ? {
                  animation: `ld-scrub-pill-${pillChapterDir > 0 ? "r" : "l"} 160ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                }
              : undefined
          }
        >
          {previewChapter.title}
        </span>
        <span aria-hidden="true" className="text-[11px] leading-none text-[#B0B0B0] dark:text-[#555555]">
          ·
        </span>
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
      <div
        ref={rootRef}
        className={`relative flex w-full max-w-[304px] flex-col select-none ${className}`}
      >
        {/* Invisible width probe for smooth adaptive floating pill width */}
        <div
          ref={pillMeasureRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center px-2.5 py-[6px]"
        >
          {renderPillContent(false)}
        </div>

        {/* Floating scrub preview pill + independently tracking caret */}
        <div className="relative h-[40px] w-full">
          <span
            ref={pillCaretRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[25px] left-0 z-20 h-[6px] w-[6px] rounded-[1px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0"
            style={{ opacity: 0 }}
          />
          <div
            ref={pillWrapRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-20 flex h-[29px] items-center justify-center overflow-hidden rounded-full bg-[#FFFFFF] px-2.5 ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:ring-0 dark:shadow-none"
            style={{ opacity: 0 }}
          >
            {renderPillContent(true)}
          </div>
        </div>

        {/* Interactive segmented chapter track (generous 28px hit target) */}
        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="Playback timeline"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatTime(currentTime)}, ${activeChapter.title}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          className="relative flex h-[28px] w-full cursor-pointer touch-none items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45"
        >
          <div
            ref={trackRowRef}
            className="relative flex w-full items-center"
            style={{ gap: `${GAP_PX}px` }}
          >
            {chapters.map((ch, idx) => {
              const start = ch.start;
              const end = idx < chapters.length - 1 ? chapters[idx + 1].start : duration;
              const weight = Math.max(1, end - start);
              return (
                <div
                  key={ch.id}
                  ref={(el) => {
                    segRefs.current[idx] = el;
                  }}
                  style={{
                    flexGrow: weight,
                    flexBasis: 0,
                    height: "4px",
                  }}
                  className="relative overflow-hidden rounded-full bg-[#E5E5E5] dark:bg-[#262626]"
                >
                  {/* Hover preview ghost fill */}
                  <div
                    ref={(el) => {
                      ghostRefs.current[idx] = el;
                    }}
                    className="pointer-events-none absolute inset-0 origin-left bg-black/[0.13] dark:bg-white/[0.16]"
                    style={{ transform: "scaleX(0)", opacity: 0 }}
                  />
                  {/* Active played fill */}
                  <div
                    ref={(el) => {
                      fillRefs.current[idx] = el;
                    }}
                    className="pointer-events-none absolute inset-0 origin-left bg-[#141414] dark:bg-[#F5F5F5]"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
              );
            })}

            {/* Morphing playhead: 13x13 circle while scrubbing -> crisp 4.5x17 detent needle when magnetically snapped */}
            <div
              ref={thumbRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-0 z-10 rounded-full bg-[#141414] ring-[2px] ring-[#FFFFFF] transition-[box-shadow] duration-200 [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:bg-[#FFFFFF] dark:ring-[#141414] dark:[@media(hover:hover)]:group-hover:ring-[#181818]"
              style={{ width: "13px", height: "13px", opacity: 0 }}
            />
          </div>
        </div>

        {/* Quiet bottom metadata row: play/pause + elapsed | ‹ chapter › | duration */}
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
            <button
              type="button"
              disabled={disabled || (activeChapterIdx === 0 && currentTime < 2)}
              aria-label="Previous chapter"
              onClick={() => stepChapter(-1)}
              className="inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A8A8A] transition-[background-color,color,transform,opacity] duration-150 active:scale-[0.9] disabled:pointer-events-none disabled:opacity-25 [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#6E6E6E] dark:[@media(hover:hover)]:hover:bg-white/[0.08] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            >
              <svg viewBox="0 0 12 12" className="h-[10px] w-[10px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7.5 2.75 4.25 6l3.25 3.25" />
              </svg>
            </button>

            <div className="min-w-0 overflow-hidden text-center">
              <span
                key={activeChapter.id}
                className="inline-block truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#333333] dark:text-[#D4D4D4]"
                style={
                  reducedMotion
                    ? undefined
                    : {
                        animation: `ld-scrub-ch-${chapterSlideDir > 0 ? "up" : "dn"} 180ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                      }
                }
              >
                {activeChapter.title}
              </span>
            </div>

            <button
              type="button"
              disabled={disabled || activeChapterIdx >= chapters.length - 1}
              aria-label="Next chapter"
              onClick={() => stepChapter(1)}
              className="inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A8A8A] transition-[background-color,color,transform,opacity] duration-150 active:scale-[0.9] disabled:pointer-events-none disabled:opacity-25 [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#6E6E6E] dark:[@media(hover:hover)]:hover:bg-white/[0.08] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            >
              <svg viewBox="0 0 12 12" className="h-[10px] w-[10px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4.5 2.75 7.75 6 4.5 9.25" />
              </svg>
            </button>
          </div>

          <span className="font-mono text-[11px] leading-none font-medium text-[#6E6E6E] tabular-nums dark:text-[#787878]">
            {formatTime(duration)}
          </span>
        </div>

        <style>{`
          @keyframes ld-scrub-ch-up {
            from { opacity: 0; transform: translate(0px, 5px); }
            to { opacity: 1; transform: translate(0px, 0px); }
          }
          @keyframes ld-scrub-ch-dn {
            from { opacity: 0; transform: translate(0px, -5px); }
            to { opacity: 1; transform: translate(0px, 0px); }
          }
          @keyframes ld-scrub-pill-r {
            from { opacity: 0; transform: translate(5px, 0px); }
            to { opacity: 1; transform: translate(0px, 0px); }
          }
          @keyframes ld-scrub-pill-l {
            from { opacity: 0; transform: translate(-5px, 0px); }
            to { opacity: 1; transform: translate(0px, 0px); }
          }
        `}</style>
      </div>
    );
  }
);
