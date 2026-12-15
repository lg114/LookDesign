"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowUp, Check, Mic, Trash2, X } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { capturePointer, clamp, releasePointer, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

type DictationPhase = "idle" | "recording" | "sent";

interface LiveWord {
  id: number;
  text: string;
}

const PHRASES: readonly (readonly string[])[] = [
  ["Keep", "surfaces", "pure", "flat"],
  ["Tighten", "spring", "damping", "slightly"],
  ["Ship", "the", "voice", "input", "today"],
];

// Tape waveform geometry (right-to-left scrolling voice monitor in bottom row)
const TAPE_W = 148;
const TAPE_H = 26;
const BAR_W = 1.8;
const BAR_STEP = 4;
const BAR_COUNT = 39; // 39 * 4 = 156px (8px scroll bleed past 148px viewBox)
const TAPE_SPEED_PX = 34;

// Top live-transcript deck height when recording
const TRANSCRIPT_DECK_H = 26;
const TRANSCRIPT_DECK_MB = 8;

// Right mic pill spring widths
const PILL_IDLE_W = 30;
const PILL_ACTIVE_W = 70;
const PILL_CANCEL_W = 32;

const CANCEL_DRAG_PX = 54;
const HOLD_TAP_THRESHOLD_MS = 260;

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

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

/**
 * Generates an organic spoken-cadence bar amplitude (0..1) synchronized with
 * real-time word recognition impulses.
 */
function sampleVoiceLevel(t: number, seed: number, speechBurst: number): number {
  const syllable =
    Math.sin(t * 7.2 + seed * 1.7) * 0.5 + Math.sin(t * 13.4 - seed * 0.9) * 0.5;
  const micro = Math.sin(t * 24.5 + seed * 3.1) * 0.14;
  const burstFloor = 0.14 + speechBurst * 0.52;
  const raw = burstFloor + Math.max(0, syllable) * (0.22 + speechBurst * 0.36) + micro;
  return clamp(raw, 0.08, 1);
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function barFillColor(level: number, cancelMix: number): string {
  const baseLum = Math.round(135 + level * 115); // #878787 (quiet) -> #FAFAFA (peak)
  const r = lerpChannel(baseLum, 248, cancelMix);
  const g = lerpChannel(baseLum, 113, cancelMix);
  const b = lerpChannel(baseLum, 113, cancelMix);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Crisp soft-ink reveal for each live-recognized word appearing in the top transcript row.
 */
function LiveTranscriptWord({
  text,
  reducedMotion,
}: {
  text: string;
  reducedMotion: boolean;
}) {
  const [settled, setSettled] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setSettled(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setSettled(true));
    return () => window.cancelAnimationFrame(raf);
  }, [reducedMotion]);

  return (
    <span
      className={`inline-block transition-[opacity,transform,filter] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        settled
          ? "translate-y-0 opacity-100 blur-0"
          : "translate-y-[2.5px] opacity-0 blur-[2px]"
      }`}
    >
      {text}
    </span>
  );
}

export function VoiceTapeDictation({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const inputId = useId();
  const shellRef = useRef<HTMLFormElement | null>(null);
  const topDeckRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const micPillRef = useRef<HTMLButtonElement | null>(null);
  const barRefs = useRef<Array<SVGRectElement | null>>([]);

  const [phase, setPhase] = useState<DictationPhase>("idle");
  const [value, setValue] = useState("");
  const [prefixText, setPrefixText] = useState("");
  const [liveWords, setLiveWords] = useState<LiveWord[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cancelArmed, setCancelArmed] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs synced via useEffect
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const phaseRef = useRef<DictationPhase>(phase);
  const valueRef = useRef(value);
  const prefixTextRef = useRef(prefixText);
  const liveWordsRef = useRef(liveWords);
  const prevInteractiveRef = useRef(interactive);

  const phraseIndexRef = useRef(0);
  const wordIdRef = useRef(1);
  const wordTimerRef = useRef<number | null>(null);
  const sentTimerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  // Pointer gesture tracking for dual tap / hold / slide-left-to-cancel
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    downX: 0,
    downTime: 0,
    wasAlreadyRecording: false,
    moved: false,
    armed: false,
  });
  const suppressNextClickRef = useRef(false);

  // Imperative 60fps rAF state for springs + scrolling tape buffer
  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    recordStartMs: 0,
    lastWholeSec: -1,
    voiceSeed: 0.7,
    speechBurst: 0,
    scrollOffset: 0,
    bars: new Array<number>(BAR_COUNT).fill(0.08),
    // Top live-transcript deck open spring (0 <-> 1)
    deckOpen: 0,
    deckOpenVel: 0,
    targetDeckOpen: 0,
    // Capsule inhale scale spring
    scale: 1,
    scaleVel: 0,
    targetScale: 1,
    // Right pill morph width spring (30 <-> 70 <-> 32)
    pillW: PILL_IDLE_W,
    pillWVel: 0,
    targetPillW: PILL_IDLE_W,
    // Right pill rubber-band slide-left offset
    pillX: 0,
    pillXVel: 0,
    targetPillX: 0,
    // Tape amplitude envelope (0 collapsed <-> 1 active)
    tapeEnv: 0,
    tapeEnvVel: 0,
    targetTapeEnv: 0,
    // Cancel tint/flatten interpolation (0 <-> 1)
    cancelMix: 0,
    targetCancelMix: 0,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    prefixTextRef.current = prefixText;
  }, [prefixText]);

  useEffect(() => {
    liveWordsRef.current = liveWords;
  }, [liveWords]);

  const clearActionTimers = useCallback(() => {
    if (wordTimerRef.current !== null) {
      window.clearTimeout(wordTimerRef.current);
      wordTimerRef.current = null;
    }
    if (sentTimerRef.current !== null) {
      window.clearTimeout(sentTimerRef.current);
      sentTimerRef.current = null;
    }
  }, []);

  const paintVisuals = useCallback(() => {
    const a = animRef.current;

    if (shellRef.current) {
      shellRef.current.style.transform = `scale(${a.scale.toFixed(4)})`;
    }
    if (topDeckRef.current) {
      const open = clamp(a.deckOpen, 0, 1.08);
      const h = Math.max(0, open * TRANSCRIPT_DECK_H);
      const mb = Math.max(0, open * TRANSCRIPT_DECK_MB);
      topDeckRef.current.style.height = `${h.toFixed(2)}px`;
      topDeckRef.current.style.marginBottom = `${mb.toFixed(2)}px`;
      topDeckRef.current.style.opacity = clamp(open * 1.25, 0, 1).toFixed(3);
    }
    if (micPillRef.current) {
      micPillRef.current.style.width = `${Math.max(PILL_IDLE_W, a.pillW).toFixed(2)}px`;
      micPillRef.current.style.transform = `translate3d(${a.pillX.toFixed(2)}px, 0, 0)`;
    }

    const env = clamp(a.tapeEnv, 0, 1);
    const flatten = 1 - a.cancelMix * 0.88;
    const minH = 2.4;
    const maxSpan = 18.2; // max bar height = 20.6px inside 26px viewBox

    for (let i = 0; i < BAR_COUNT; i++) {
      const rect = barRefs.current[i];
      if (!rect) continue;
      const lvl = a.bars[i];
      const h = minH + lvl * maxSpan * env * flatten;
      const x = i * BAR_STEP - a.scrollOffset;
      const y = (TAPE_H - h) * 0.5;
      rect.setAttribute("x", x.toFixed(2));
      rect.setAttribute("y", y.toFixed(2));
      rect.setAttribute("height", h.toFixed(2));
      rect.setAttribute("fill", barFillColor(lvl * env, a.cancelMix));
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;

      const isRec = phaseRef.current === "recording";

      if (isRec && a.recordStartMs > 0) {
        const sec = Math.floor((now - a.recordStartMs) / 1000);
        if (sec !== a.lastWholeSec) {
          a.lastWholeSec = sec;
          setElapsedSec(sec);
        }
      }

      if (reducedRef.current) {
        a.deckOpen = a.targetDeckOpen;
        a.deckOpenVel = 0;
        a.scale = a.targetScale;
        a.scaleVel = 0;
        a.pillW = a.targetPillW;
        a.pillWVel = 0;
        a.pillX = a.targetPillX;
        a.pillXVel = 0;
        a.tapeEnv = a.targetTapeEnv;
        a.tapeEnvVel = 0;
        a.cancelMix = a.targetCancelMix;
        paintVisuals();
        if (!isRec) {
          a.rafId = 0;
          return;
        }
        a.rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Decay speech syllable burst organically toward ambient floor between recognized words
      a.speechBurst = Math.max(0.18, a.speechBurst - dt * 1.45);

      // Advance scrolling voice tape continuously right-to-left while recording
      if (isRec) {
        a.scrollOffset += dt * TAPE_SPEED_PX;
        const elapsed = (now - a.recordStartMs) / 1000;
        while (a.scrollOffset >= BAR_STEP) {
          a.scrollOffset -= BAR_STEP;
          a.bars.shift();
          a.bars.push(sampleVoiceLevel(elapsed, a.voiceSeed, a.speechBurst));
        }
      }

      // 2nd-order damped springs for deck expansion, capsule inhale, pill morph, and tape envelope
      const dk = stepSpring(a.deckOpen, a.deckOpenVel, a.targetDeckOpen, 320, 27, dt);
      a.deckOpen = dk[0];
      a.deckOpenVel = dk[1];

      const sc = stepSpring(a.scale, a.scaleVel, a.targetScale, 320, 26, dt);
      a.scale = sc[0];
      a.scaleVel = sc[1];

      const pw = stepSpring(a.pillW, a.pillWVel, a.targetPillW, 380, 28, dt);
      a.pillW = pw[0];
      a.pillWVel = pw[1];

      const px = stepSpring(a.pillX, a.pillXVel, a.targetPillX, 400, 29, dt);
      a.pillX = px[0];
      a.pillXVel = px[1];

      const te = stepSpring(a.tapeEnv, a.tapeEnvVel, a.targetTapeEnv, 290, 25, dt);
      a.tapeEnv = te[0];
      a.tapeEnvVel = te[1];

      const mixRate = 1 - Math.exp(-16 * dt);
      a.cancelMix += (a.targetCancelMix - a.cancelMix) * mixRate;

      paintVisuals();

      const settled =
        !isRec &&
        Math.abs(a.deckOpen - a.targetDeckOpen) < 0.005 &&
        Math.abs(a.deckOpenVel) < 0.03 &&
        Math.abs(a.scale - a.targetScale) < 0.0005 &&
        Math.abs(a.scaleVel) < 0.002 &&
        Math.abs(a.pillW - a.targetPillW) < 0.12 &&
        Math.abs(a.pillWVel) < 0.3 &&
        Math.abs(a.pillX - a.targetPillX) < 0.1 &&
        Math.abs(a.pillXVel) < 0.3 &&
        Math.abs(a.tapeEnv - a.targetTapeEnv) < 0.008 &&
        Math.abs(a.tapeEnvVel) < 0.05 &&
        Math.abs(a.cancelMix - a.targetCancelMix) < 0.01;

      if (settled) {
        a.deckOpen = a.targetDeckOpen;
        a.deckOpenVel = 0;
        a.scale = a.targetScale;
        a.scaleVel = 0;
        a.pillW = a.targetPillW;
        a.pillWVel = 0;
        a.pillX = a.targetPillX;
        a.pillXVel = 0;
        a.tapeEnv = a.targetTapeEnv;
        a.tapeEnvVel = 0;
        a.cancelMix = a.targetCancelMix;
        paintVisuals();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintVisuals]);

  // Paint initial geometry synchronously before first frame (zero JSX inline style conflict)
  useLayoutEffect(() => {
    paintVisuals();
  }, [paintVisuals]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      clearActionTimers();
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, [clearActionTimers]);

  const stopRecording = useCallback(
    (options?: { discard?: boolean; announce?: boolean; onDone?: () => void }) => {
      const discard = options?.discard ?? false;
      const announce = options?.announce ?? false;

      clearActionTimers();
      setCancelArmed(false);

      const committedPrefix = prefixTextRef.current.trim();
      const recognized = liveWordsRef.current.map((w) => w.text).join(" ").trim();
      const nextValue = discard
        ? committedPrefix
        : [committedPrefix, recognized].filter(Boolean).join(" ");

      const a = animRef.current;
      a.targetDeckOpen = 0;
      a.targetScale = 1;
      a.targetPillW = PILL_IDLE_W;
      a.targetPillX = 0;
      a.targetTapeEnv = 0;
      a.targetCancelMix = 0;
      a.speechBurst = 0;

      setValue(nextValue);
      valueRef.current = nextValue;
      setPrefixText("");
      prefixTextRef.current = "";
      setLiveWords([]);
      liveWordsRef.current = [];
      setPhase("idle");
      phaseRef.current = "idle";

      if (announce) {
        setLiveStatus(
          discard
            ? "Recording discarded"
            : nextValue
              ? `Transcribed: ${nextValue}`
              : "Recording stopped"
        );
      }

      kickLoop();
      options?.onDone?.();
    },
    [clearActionTimers, kickLoop]
  );

  const startRecording = useCallback(
    (options?: { announce?: boolean; onComplete?: () => void }) => {
      const announce = options?.announce ?? false;
      clearActionTimers();
      setCancelArmed(false);
      setElapsedSec(0);

      const phrase = PHRASES[phraseIndexRef.current % PHRASES.length];
      phraseIndexRef.current += 1;

      const existing = valueRef.current.trim();
      const keepPrefix = existing.length > 0 && existing.length <= 18 ? existing : "";
      setPrefixText(keepPrefix);
      prefixTextRef.current = keepPrefix;
      setLiveWords([]);
      liveWordsRef.current = [];

      const a = animRef.current;
      a.recordStartMs = performance.now();
      a.lastWholeSec = 0;
      a.voiceSeed = 0.7 + phraseIndexRef.current * 2.13;
      a.speechBurst = 0.75;
      a.scrollOffset = 0;

      for (let i = 0; i < BAR_COUNT; i++) {
        if (reducedRef.current) {
          a.bars[i] = sampleVoiceLevel(i * 0.14, a.voiceSeed, 0.7) * 0.72;
        } else {
          const tail = i >= BAR_COUNT - 5 ? (i - (BAR_COUNT - 5)) / 5 : 0;
          a.bars[i] = 0.08 + tail * sampleVoiceLevel(i * 0.11, a.voiceSeed, 0.7) * 0.58;
        }
      }

      a.targetDeckOpen = 1;
      a.targetScale = reducedRef.current ? 1 : 1.014;
      a.targetPillW = PILL_ACTIVE_W;
      a.targetPillX = 0;
      a.targetTapeEnv = 1;
      a.targetCancelMix = 0;

      setPhase("recording");
      phaseRef.current = "recording";
      if (announce) setLiveStatus("Recording voice");
      kickLoop();

      // Stream live recognized words into the top transcript row in sync with tape voice bursts
      let idx = 0;
      const emitNextWord = () => {
        if (phaseRef.current !== "recording") return;

        const word = phrase[idx];
        idx += 1;
        const updated = [...liveWordsRef.current, { id: wordIdRef.current++, text: word }];
        liveWordsRef.current = updated;
        setLiveWords(updated);

        // Surge bottom scrolling tape bars to match each recognized word's syllable weight
        animRef.current.speechBurst = clamp(0.75 + word.length * 0.055, 0.8, 1.15);

        if (idx < phrase.length) {
          const delay = reducedRef.current ? 260 : 370 + Math.min(word.length, 8) * 26;
          wordTimerRef.current = window.setTimeout(emitNextWord, delay);
        } else {
          // Stay open while user is actively holding; in tap mode or autoDemo, pause briefly then commit
          wordTimerRef.current = window.setTimeout(() => {
            wordTimerRef.current = null;
            if (phaseRef.current === "recording" && !dragRef.current.active) {
              stopRecording({
                discard: false,
                announce,
                onDone: options?.onComplete,
              });
            }
          }, reducedRef.current ? 300 : 620);
        }
      };

      wordTimerRef.current = window.setTimeout(emitNextWord, reducedRef.current ? 160 : 340);
    },
    [clearActionTimers, kickLoop, stopRecording]
  );

  const triggerSend = useCallback(
    (options?: { announce?: boolean; onDone?: () => void }) => {
      const announce = options?.announce ?? false;
      const trimmed = valueRef.current.trim();
      if (!trimmed) return;

      clearActionTimers();
      setValue("");
      valueRef.current = "";
      setPrefixText("");
      setLiveWords([]);
      setPhase("sent");
      phaseRef.current = "sent";
      if (announce) setLiveStatus("Sent");

      sentTimerRef.current = window.setTimeout(() => {
        sentTimerRef.current = null;
        setPhase("idle");
        phaseRef.current = "idle";
        if (announce) setLiveStatus("");
        options?.onDone?.();
      }, 880);
    },
    [clearActionTimers]
  );

  // Clean up active drag, timers, and announcements when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      dragRef.current.active = false;
      dragRef.current.pointerId = -1;
      dragRef.current.armed = false;
      clearActionTimers();
      setCancelArmed(false);
      setPrefixText("");
      setLiveWords([]);
      setValue("");
      setPhase("idle");
      setLiveStatus("");
      const a = animRef.current;
      a.targetDeckOpen = 0;
      a.targetScale = 1;
      a.targetPillW = PILL_IDLE_W;
      a.targetPillX = 0;
      a.targetTapeEnv = 0;
      a.targetCancelMix = 0;
      a.speechBurst = 0;
      kickLoop();
    }
  }, [interactive, clearActionTimers, kickLoop]);

  // Autonomous showcase: idle -> top live words + bottom rolling tape & morphed pill -> fold -> send -> loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        clearActionTimers();
        setCancelArmed(false);
        setPrefixText("");
        setLiveWords([]);
        setValue("");
        setPhase("idle");
        const a = animRef.current;
        a.targetDeckOpen = 0;
        a.targetScale = 1;
        a.targetPillW = PILL_IDLE_W;
        a.targetPillX = 0;
        a.targetTapeEnv = 0;
        a.targetCancelMix = 0;
        a.speechBurst = 0;
        kickLoop();
      }
      return;
    }

    let active = true;

    const schedule = (fn: () => void, ms: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runCycle = () => {
      startRecording({
        announce: false,
        onComplete: () => {
          if (!active) return;
          schedule(() => {
            triggerSend({
              announce: false,
              onDone: () => {
                if (!active) return;
                schedule(runCycle, 760);
              },
            });
          }, 1500);
        },
      });
    };

    schedule(runCycle, 680);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      clearActionTimers();
    };
  }, [runAutoDemo, userTookControl, clearActionTimers, kickLoop, startRecording, triggerSend]);

  // Pointer handlers on the morphing Mic Pill: tap-to-toggle + hold-to-speak + slide-left-to-cancel
  const handleMicPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!interactiveRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.stopPropagation();
      stopAutoDemo();
      capturePointer(e.currentTarget, e.pointerId);

      const wasRec = phaseRef.current === "recording";
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        downX: e.clientX,
        downTime: performance.now(),
        wasAlreadyRecording: wasRec,
        moved: false,
        armed: false,
      };
      suppressNextClickRef.current = true;

      if (!wasRec) {
        startRecording({ announce: true });
      }
    },
    [stopAutoDemo, startRecording]
  );

  const handleMicPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId || d.wasAlreadyRecording) return;
      if (phaseRef.current !== "recording") return;

      const rawDx = e.clientX - d.downX;
      if (Math.abs(rawDx) > 5) d.moved = true;

      const leftPull = clamp(-rawDx, 0, CANCEL_DRAG_PX * 1.45);
      const progress = clamp(leftPull / CANCEL_DRAG_PX, 0, 1);
      const armed = progress >= 0.82;

      const a = animRef.current;
      a.targetPillX = -Math.min(leftPull * 0.48, 30);
      a.targetPillW = armed
        ? PILL_CANCEL_W
        : PILL_ACTIVE_W - (PILL_ACTIVE_W - PILL_CANCEL_W) * progress * 0.65;
      a.targetCancelMix = progress;
      kickLoop();

      if (armed !== d.armed) {
        d.armed = armed;
        setCancelArmed(armed);
      }
    },
    [kickLoop]
  );

  const endMicGesture = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      releasePointer(e.currentTarget, e.pointerId);
      d.active = false;
      d.pointerId = -1;

      const elapsed = performance.now() - d.downTime;
      const shouldDiscard = cancelled || d.armed;

      if (d.wasAlreadyRecording) {
        stopRecording({ discard: false, announce: true });
        return;
      }

      if (phaseRef.current !== "recording") {
        animRef.current.targetPillX = 0;
        animRef.current.targetCancelMix = 0;
        setCancelArmed(false);
        kickLoop();
        return;
      }

      if (shouldDiscard) {
        stopRecording({ discard: true, announce: true });
        return;
      }

      // Quick tap (< 260ms, no slide): latch recording open; user taps ✓ or × when done
      if (elapsed < HOLD_TAP_THRESHOLD_MS && !d.moved) {
        animRef.current.targetPillX = 0;
        animRef.current.targetPillW = PILL_ACTIVE_W;
        animRef.current.targetCancelMix = 0;
        kickLoop();
        return;
      }

      // Hold-and-release in place: finish & keep all live recognized words
      stopRecording({ discard: false, announce: true });
    },
    [stopRecording, kickLoop]
  );

  const handleMicClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (!interactiveRef.current) return;
      stopAutoDemo();

      if (phaseRef.current === "recording") {
        stopRecording({ discard: false, announce: true });
      } else {
        startRecording({ announce: true });
      }
    },
    [stopAutoDemo, startRecording, stopRecording]
  );

  const handleCancelClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!interactiveRef.current || phaseRef.current !== "recording") return;
      stopAutoDemo();
      stopRecording({ discard: true, announce: true });
    },
    [stopAutoDemo, stopRecording]
  );

  const handleFormSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!interactiveRef.current) return;
      stopAutoDemo();
      if (phaseRef.current === "idle" && valueRef.current.trim().length > 0) {
        inputRef.current?.blur();
        triggerSend({ announce: true });
      }
    },
    [stopAutoDemo, triggerSend]
  );

  const isRecording = phase === "recording";
  const isSent = phase === "sent";
  const hasText = value.trim().length > 0;
  const showSend = phase === "idle" && hasText;
  const hasLiveTranscript = Boolean(prefixText) || liveWords.length > 0;

  const shellToneClass = cancelArmed
    ? "bg-[#2C1B1E]"
    : isRecording
      ? "bg-[#252525]"
      : hasText
        ? "bg-[#232323] focus-within:bg-[#272727]"
        : "bg-[#1E1E1E] focus-within:bg-[#262626]";

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <form
        ref={shellRef}
        onSubmit={handleFormSubmit}
        data-testid="voice-tape-form"
        data-phase={phase}
        className={`relative flex w-[274px] max-w-full flex-col rounded-[22px] p-[8px] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none ${shellToneClass}`}
      >
        {/* Top Row: Live Speech-to-Text Transcript Deck (smoothly unfolds upward while recording) */}
        <div
          ref={topDeckRef}
          aria-hidden={!isRecording}
          className="mb-0 h-0 w-full overflow-hidden px-[7px] opacity-0"
        >
          <div className="flex h-[26px] w-full items-center justify-end overflow-hidden whitespace-nowrap text-[13px] leading-[1.45] tracking-[-0.01em]">
            <div className="inline-flex min-w-full items-center">
              {!hasLiveTranscript ? (
                <span className="text-[#858585]">Listening…</span>
              ) : (
                <>
                  {prefixText ? (
                    <span className="mr-[4px] text-[#B5B5B5]">{prefixText}</span>
                  ) : null}

                  {liveWords.map((word, idx) => (
                    <React.Fragment key={word.id}>
                      {idx > 0 ? <span className="inline-block w-[3.5px]" /> : null}
                      <span
                        className={
                          cancelArmed
                            ? "text-[#FCA5A5]/75 transition-colors duration-150"
                            : "text-[#FAFAFA] transition-colors duration-150"
                        }
                      >
                        <LiveTranscriptWord text={word.text} reducedMotion={reducedMotion} />
                      </span>
                    </React.Fragment>
                  ))}

                  <span
                    aria-hidden="true"
                    className={`ml-[2px] inline-block h-[13px] w-[1.5px] shrink-0 rounded-full animate-pulse motion-reduce:animate-none ${
                      cancelArmed ? "bg-[#F87171]" : "bg-[#FAFAFA]/75"
                    }`}
                  />
                </>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Row (persistent anchor): idle input <-> [Cancel X | Scrolling Tape | Morphed Pill] */}
        <div className="relative flex w-full items-center gap-[8px]">
          {/* Left cancel button smoothly unfolds only while recording */}
          <button
            type="button"
            disabled={!interactive || !isRecording}
            tabIndex={isRecording ? 0 : -1}
            aria-hidden={!isRecording || undefined}
            aria-label="Cancel recording"
            onClick={handleCancelClick}
            className={`inline-flex h-[28px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#323232] text-[#B8B8B8] transition-[width,opacity,transform,margin,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
              isRecording
                ? `w-[28px] scale-100 opacity-100 ${
                    interactive
                      ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#3C3C3C] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                      : "pointer-events-none"
                  }`
                : "pointer-events-none -mr-[8px] w-0 scale-75 opacity-0"
            }`}
          >
            <X className="h-[13px] w-[13px]" strokeWidth={2.2} aria-hidden="true" />
          </button>

          {/* Center slot: idle editable input OR live scrolling voice tape */}
          <div className="relative flex min-h-[30px] flex-1 items-center overflow-hidden">
            <label htmlFor={inputId} className="sr-only">
              Voice or text message
            </label>

            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={value}
              spellCheck={false}
              autoComplete="off"
              disabled={!interactive}
              tabIndex={isRecording ? -1 : 0}
              aria-hidden={isRecording || undefined}
              placeholder={isSent ? "Message sent…" : "Speak or type…"}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                stopAutoDemo();
                if (phase === "sent") setPhase("idle");
                if (liveStatus) setLiveStatus("");
                setValue(e.target.value);
              }}
              className={`w-full bg-transparent py-[4px] pl-[7px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA] outline-none transition-opacity duration-150 select-text placeholder:text-[#808080] motion-reduce:transition-none ${
                isRecording ? "pointer-events-none opacity-0" : "opacity-100"
              }`}
            />

            {/* Live right-to-left scrolling vertical voice tape */}
            <div
              aria-hidden={!isRecording}
              className={`pointer-events-none absolute inset-0 flex items-center transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isRecording ? "opacity-100" : "opacity-0"
              }`}
            >
              <svg
                viewBox={`0 0 ${TAPE_W} ${TAPE_H}`}
                preserveAspectRatio="none"
                className="h-[26px] w-full [mask-image:linear-gradient(90deg,transparent_0%,black_12%,black_90%,transparent_100%)]"
              >
                {Array.from({ length: BAR_COUNT }, (_, idx) => (
                  <rect
                    key={idx}
                    ref={(el) => {
                      barRefs.current[idx] = el;
                    }}
                    x={idx * BAR_STEP}
                    y={(TAPE_H - 2.4) * 0.5}
                    width={BAR_W}
                    height={2.4}
                    rx={BAR_W * 0.5}
                    fill="#9A9A9A"
                  />
                ))}
              </svg>
            </div>
          </div>

          {/* Right action cluster: persistent spring-morphing Mic Pill + contextual Send */}
          <div className="relative flex shrink-0 items-center gap-[5px]">
            <button
              ref={micPillRef}
              type="button"
              disabled={!interactive}
              aria-pressed={isRecording}
              aria-label={
                cancelArmed
                  ? "Release to cancel recording"
                  : isRecording
                    ? "Finish recording"
                    : "Dictate message"
              }
              onPointerDown={handleMicPointerDown}
              onPointerMove={handleMicPointerMove}
              onPointerUp={(e) => endMicGesture(e, false)}
              onPointerCancel={(e) => endMicGesture(e, true)}
              onClick={handleMicClick}
              onKeyDown={(e) => {
                if (e.key === "Escape" && phaseRef.current === "recording") {
                  e.preventDefault();
                  e.stopPropagation();
                  stopRecording({ discard: true, announce: true });
                }
              }}
              className={`relative z-10 inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
                interactive ? "cursor-pointer touch-none" : "pointer-events-none"
              } ${
                cancelArmed
                  ? "bg-[#CF3040] text-[#FAFAFA]"
                  : isRecording
                    ? "bg-[#FAFAFA] text-[#141414]"
                    : showSend
                      ? "bg-transparent text-[#9A9A9A] [@media(hover:hover)]:hover:bg-[#2E2E2E] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                      : "bg-[#2C2C2C] text-[#E5E5E5] [@media(hover:hover)]:hover:bg-[#353535] [@media(hover:hover)]:hover:text-[#FAFAFA]"
              }`}
            >
              {/* Idle Mic icon */}
              <Mic
                className={`absolute h-[14px] w-[14px] transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
                  isRecording ? "scale-75 opacity-0" : "scale-100 opacity-100"
                }`}
                strokeWidth={2.05}
                aria-hidden="true"
              />

              {/* Active morphed pill face: live crimson dot + tabular timer + check */}
              <span
                aria-hidden="true"
                className={`inline-flex items-center gap-[5px] whitespace-nowrap transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
                  isRecording && !cancelArmed
                    ? "scale-100 opacity-100"
                    : "scale-90 opacity-0"
                }`}
              >
                <span className="h-[5px] w-[5px] shrink-0 rounded-full bg-[#DC2626] animate-pulse motion-reduce:animate-none" />
                <span className="text-[11px] leading-none font-semibold tracking-[-0.01em] tabular-nums">
                  {formatTimer(elapsedSec)}
                </span>
                <Check className="h-[12.5px] w-[12.5px] shrink-0" strokeWidth={2.4} />
              </span>

              {/* Cancel-armed trash icon */}
              <Trash2
                className={`absolute h-[13.5px] w-[13.5px] transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
                  cancelArmed ? "scale-100 opacity-100" : "scale-75 opacity-0"
                }`}
                strokeWidth={2.1}
                aria-hidden="true"
              />
            </button>

            {/* Contextual Send button when text is ready */}
            <button
              type="submit"
              disabled={!interactive || !showSend}
              tabIndex={showSend ? 0 : -1}
              aria-hidden={!showSend || undefined}
              aria-label="Send message"
              onClick={(e) => e.stopPropagation()}
              className={`inline-flex h-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FAFAFA] text-[#141414] transition-[width,opacity,transform,margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
                showSend
                  ? `w-[30px] scale-100 opacity-100 ${
                      interactive
                        ? "cursor-pointer [@media(hover:hover)]:hover:scale-[1.05] active:scale-[0.92]"
                        : "pointer-events-none"
                    }`
                  : "pointer-events-none -ml-[5px] w-0 scale-75 opacity-0"
              }`}
            >
              <ArrowUp className="h-[14px] w-[14px]" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </form>
    </div>
  );
}
