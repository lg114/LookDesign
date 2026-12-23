"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowUp, Check, Mic, Trash2, X } from "lucide-react";

type DictationPhase = "idle" | "recording" | "sent";

interface LiveWord {
  id: number;
  text: string;
}

export interface VoiceTapeDictationHandle {
  startDemoRecording: (onComplete?: () => void) => void;
  triggerDemoSend: (onDone?: () => void) => void;
  reset: () => void;
}

export interface VoiceTapeDictationProps {
  placeholder?: string;
  /** Demo phrases streamed word-by-word when no live speech recognition stream is connected. */
  samplePhrases?: readonly (readonly string[])[];
  /** Optional real-time normalized microphone level reader (0..1), e.g. from Web Audio AnalyserNode. */
  getAudioLevel?: () => number;
  onSubmit?: (text: string) => void;
  onDictationComplete?: (text: string) => void;
  onInteract?: () => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<VoiceTapeDictationHandle>;
}

const DEFAULT_PHRASES: readonly (readonly string[])[] = [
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

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function capturePointer(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Unsupported or already released pointer id
  }
}

function releasePointer(el: Element, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Unsupported or already released pointer id
  }
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function sampleVoiceLevel(t: number, seed: number, speechBurst: number): number {
  const syllable =
    Math.sin(t * 7.2 + seed * 1.7) * 0.5 + Math.sin(t * 13.4 - seed * 0.9) * 0.5;
  const micro = Math.sin(t * 24.5 + seed * 3.1) * 0.14;
  const burstFloor = 0.14 + speechBurst * 0.52;
  const raw = burstFloor + Math.max(0, syllable) * (0.22 + speechBurst * 0.36) + micro;
  return clamp(raw, 0.08, 1);
}

function barFillColor(level: number, cancelMix: number): string {
  const lvlPct = (clamp(level, 0, 1) * 100).toFixed(1);
  const base = `color-mix(in srgb, var(--bar-peak) ${lvlPct}%, var(--bar-quiet))`;
  if (cancelMix <= 0.005) return base;
  const cancelPct = (clamp(cancelMix, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--bar-cancel) ${cancelPct}%, ${base})`;
}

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
  placeholder = "Speak or type…",
  samplePhrases = DEFAULT_PHRASES,
  getAudioLevel,
  onSubmit,
  onDictationComplete,
  onInteract,
  disabled = false,
  className = "",
  ref,
}: VoiceTapeDictationProps) {
  const inputId = useId();
  const shellRef = useRef<HTMLFormElement | null>(null);
  const topDeckRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const micPillRef = useRef<HTMLButtonElement | null>(null);
  const barRefs = useRef<Array<SVGRectElement | null>>([]);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [phase, setPhase] = useState<DictationPhase>("idle");
  const [value, setValue] = useState("");
  const [prefixText, setPrefixText] = useState("");
  const [liveWords, setLiveWords] = useState<LiveWord[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cancelArmed, setCancelArmed] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs synced via useEffect
  const disabledRef = useRef(disabled);
  const reducedRef = useRef(reducedMotion);
  const phaseRef = useRef<DictationPhase>(phase);
  const valueRef = useRef(value);
  const prefixTextRef = useRef(prefixText);
  const liveWordsRef = useRef(liveWords);
  const audioLevelRef = useRef(getAudioLevel);
  const onSubmitRef = useRef(onSubmit);
  const onDictationCompleteRef = useRef(onDictationComplete);
  const onInteractRef = useRef(onInteract);

  const phraseIndexRef = useRef(0);
  const wordIdRef = useRef(1);
  const wordTimerRef = useRef<number | null>(null);
  const sentTimerRef = useRef<number | null>(null);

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

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    recordStartMs: 0,
    lastWholeSec: -1,
    voiceSeed: 0.7,
    speechBurst: 0,
    scrollOffset: 0,
    bars: new Array<number>(BAR_COUNT).fill(0.08),
    deckOpen: 0,
    deckOpenVel: 0,
    targetDeckOpen: 0,
    scale: 1,
    scaleVel: 0,
    targetScale: 1,
    pillW: PILL_IDLE_W,
    pillWVel: 0,
    targetPillW: PILL_IDLE_W,
    pillX: 0,
    pillXVel: 0,
    targetPillX: 0,
    tapeEnv: 0,
    tapeEnvVel: 0,
    targetTapeEnv: 0,
    cancelMix: 0,
    targetCancelMix: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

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

  useEffect(() => {
    audioLevelRef.current = getAudioLevel;
  }, [getAudioLevel]);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    onDictationCompleteRef.current = onDictationComplete;
  }, [onDictationComplete]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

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
      micPillRef.current.style.transform = `translate(${a.pillX.toFixed(2)}px, 0)`;
    }

    const env = clamp(a.tapeEnv, 0, 1);
    const flatten = 1 - a.cancelMix * 0.88;
    const minH = 2.4;
    const maxSpan = 18.2;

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
      rect.style.fill = barFillColor(lvl * env, a.cancelMix);
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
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

      a.speechBurst = Math.max(0.18, a.speechBurst - dt * 1.45);

      if (isRec) {
        a.scrollOffset += dt * TAPE_SPEED_PX;
        const elapsed = (now - a.recordStartMs) / 1000;
        while (a.scrollOffset >= BAR_STEP) {
          a.scrollOffset -= BAR_STEP;
          a.bars.shift();
          const nextLvl = audioLevelRef.current
            ? clamp(audioLevelRef.current(), 0.08, 1)
            : sampleVoiceLevel(elapsed, a.voiceSeed, a.speechBurst);
          a.bars.push(nextLvl);
        }
      }

      [a.deckOpen, a.deckOpenVel] = stepSpring(
        a.deckOpen,
        a.deckOpenVel,
        a.targetDeckOpen,
        320,
        27,
        dt
      );
      [a.scale, a.scaleVel] = stepSpring(a.scale, a.scaleVel, a.targetScale, 320, 26, dt);
      [a.pillW, a.pillWVel] = stepSpring(a.pillW, a.pillWVel, a.targetPillW, 380, 28, dt);
      [a.pillX, a.pillXVel] = stepSpring(a.pillX, a.pillXVel, a.targetPillX, 400, 29, dt);
      [a.tapeEnv, a.tapeEnvVel] = stepSpring(
        a.tapeEnv,
        a.tapeEnvVel,
        a.targetTapeEnv,
        290,
        25,
        dt
      );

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
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, [clearActionTimers]);

  const stopRecording = useCallback(
    (options?: { discard?: boolean; announce?: boolean; notify?: boolean; onDone?: () => void }) => {
      const discard = options?.discard ?? false;
      const announce = options?.announce ?? false;
      const notify = options?.notify ?? true;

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
      if (notify && !discard && nextValue) onDictationCompleteRef.current?.(nextValue);

      kickLoop();
      options?.onDone?.();
    },
    [clearActionTimers, kickLoop]
  );

  const startRecording = useCallback(
    (options?: { announce?: boolean; notify?: boolean; onComplete?: () => void }) => {
      if (samplePhrases.length === 0) return;
      const announce = options?.announce ?? false;
      const notify = options?.notify ?? true;
      clearActionTimers();
      setCancelArmed(false);
      setElapsedSec(0);

      const phrase = samplePhrases[phraseIndexRef.current % samplePhrases.length];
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

      let idx = 0;
      const emitNextWord = () => {
        if (phaseRef.current !== "recording") return;

        const word = phrase[idx];
        idx += 1;
        const updated = [...liveWordsRef.current, { id: wordIdRef.current++, text: word }];
        liveWordsRef.current = updated;
        setLiveWords(updated);
        animRef.current.speechBurst = clamp(0.75 + word.length * 0.055, 0.8, 1.15);

        if (idx < phrase.length) {
          const delay = reducedRef.current ? 260 : 370 + Math.min(word.length, 8) * 26;
          wordTimerRef.current = window.setTimeout(emitNextWord, delay);
        } else {
          wordTimerRef.current = window.setTimeout(() => {
            wordTimerRef.current = null;
            if (phaseRef.current === "recording" && !dragRef.current.active) {
              stopRecording({
                discard: false,
                announce,
                notify,
                onDone: options?.onComplete,
              });
            }
          }, reducedRef.current ? 300 : 620);
        }
      };

      wordTimerRef.current = window.setTimeout(emitNextWord, reducedRef.current ? 160 : 340);
    },
    [clearActionTimers, kickLoop, samplePhrases, stopRecording]
  );

  const triggerSend = useCallback(
    (options?: { announce?: boolean; notify?: boolean; onDone?: () => void }) => {
      const announce = options?.announce ?? false;
      const notify = options?.notify ?? true;
      const trimmed = valueRef.current.trim();
      if (!trimmed) return;

      clearActionTimers();
      if (notify) onSubmitRef.current?.(trimmed);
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

  // Clean up active drag, timers, and announcements when disabled transitions to true
  useEffect(() => {
    if (!disabled) return;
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
  }, [disabled, clearActionTimers, kickLoop]);

  useImperativeHandle(
    ref,
    () => ({
      startDemoRecording: (onComplete) => {
        startRecording({ announce: false, notify: false, onComplete });
      },
      triggerDemoSend: (onDone) => {
        triggerSend({ announce: false, notify: false, onDone });
      },
      reset: () => {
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
      },
    }),
    [clearActionTimers, kickLoop, startRecording, triggerSend]
  );

  const handleMicPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;

      e.stopPropagation();
      onInteractRef.current?.();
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
        startRecording({ announce: true, notify: true });
      }
    },
    [startRecording]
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
        stopRecording({ discard: false, announce: true, notify: true });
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
        stopRecording({ discard: true, announce: true, notify: true });
        return;
      }

      if (elapsed < HOLD_TAP_THRESHOLD_MS && !d.moved) {
        animRef.current.targetPillX = 0;
        animRef.current.targetPillW = PILL_ACTIVE_W;
        animRef.current.targetCancelMix = 0;
        kickLoop();
        return;
      }

      stopRecording({ discard: false, announce: true, notify: true });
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
      if (disabledRef.current) return;
      onInteractRef.current?.();

      if (phaseRef.current === "recording") {
        stopRecording({ discard: false, announce: true, notify: true });
      } else {
        startRecording({ announce: true, notify: true });
      }
    },
    [startRecording, stopRecording]
  );

  const handleCancelClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (disabledRef.current || phaseRef.current !== "recording") return;
      onInteractRef.current?.();
      stopRecording({ discard: true, announce: true, notify: true });
    },
    [stopRecording]
  );

  const handleFormSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (disabledRef.current) return;
      onInteractRef.current?.();
      if (phaseRef.current === "idle" && valueRef.current.trim().length > 0) {
        inputRef.current?.blur();
        triggerSend({ announce: true, notify: true });
      }
    },
    [triggerSend]
  );

  const isRecording = phase === "recording";
  const isSent = phase === "sent";
  const hasText = value.trim().length > 0;
  const showSend = phase === "idle" && hasText;
  const hasLiveTranscript = Boolean(prefixText) || liveWords.length > 0;

  const shellToneClass = cancelArmed
    ? "bg-[#FEE2E2] dark:bg-[#2C1B1E]"
    : isRecording
      ? "bg-[#EFEFEF] dark:bg-[#252525]"
      : hasText
        ? "bg-[#F1F1F1] focus-within:bg-[#EBEBEB] dark:bg-[#232323] dark:focus-within:bg-[#272727]"
        : "bg-[#F4F4F4] focus-within:bg-[#EDEDED] dark:bg-[#1E1E1E] dark:focus-within:bg-[#262626]";

  return (
    <form
      ref={shellRef}
      onSubmit={handleFormSubmit}
      data-testid="voice-tape-form"
      data-phase={phase}
      className={`relative flex w-[274px] max-w-full flex-col rounded-[22px] p-[8px] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none [--bar-quiet:#A3A3A3] [--bar-peak:#141414] [--bar-cancel:#DC2626] dark:[--bar-quiet:#878787] dark:[--bar-peak:#FAFAFA] dark:[--bar-cancel:#F87171] motion-reduce:transition-none ${shellToneClass} ${className}`}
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
              <span className="text-[#7A7A7A] dark:text-[#858585]">Listening…</span>
            ) : (
              <>
                {prefixText ? (
                  <span className="mr-[4px] text-[#595959] dark:text-[#B5B5B5]">{prefixText}</span>
                ) : null}

                {liveWords.map((word, idx) => (
                  <React.Fragment key={word.id}>
                    {idx > 0 ? <span className="inline-block w-[3.5px]" /> : null}
                    <span
                      className={
                        cancelArmed
                          ? "text-[#DC2626]/80 transition-colors duration-150 dark:text-[#FCA5A5]/75"
                          : "text-[#141414] transition-colors duration-150 dark:text-[#FAFAFA]"
                      }
                    >
                      <LiveTranscriptWord text={word.text} reducedMotion={reducedMotion} />
                    </span>
                  </React.Fragment>
                ))}

                <span
                  aria-hidden="true"
                  className={`ml-[2px] inline-block h-[13px] w-[1.5px] shrink-0 rounded-full ${
                    isRecording ? "animate-pulse motion-reduce:animate-none " : ""
                  }${
                    cancelArmed ? "bg-[#DC2626] dark:bg-[#F87171]" : "bg-[#141414]/75 dark:bg-[#FAFAFA]/75"
                  }`}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row (persistent anchor): idle input <-> [Cancel X | Scrolling Tape | Morphed Pill] */}
      <div className="relative flex w-full items-center gap-[8px]">
        <button
          type="button"
          disabled={disabled || !isRecording}
          tabIndex={isRecording ? 0 : -1}
          aria-hidden={!isRecording || undefined}
          aria-label="Cancel recording"
          onClick={handleCancelClick}
          className={`inline-flex h-[28px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E2E2E2] text-[#555555] transition-[width,opacity,transform,margin,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 motion-reduce:transition-none dark:bg-[#323232] dark:text-[#B8B8B8] dark:focus-visible:outline-white/75 ${
            isRecording
              ? `w-[28px] scale-100 opacity-100 ${
                  disabled
                    ? "pointer-events-none"
                    : "cursor-pointer [@media(hover:hover)]:hover:bg-[#D6D6D6] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#3C3C3C] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                }`
              : "pointer-events-none -mr-[8px] w-0 scale-75 opacity-0"
          }`}
        >
          <X className="h-[13px] w-[13px]" strokeWidth={2.2} aria-hidden="true" />
        </button>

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
            disabled={disabled}
            tabIndex={isRecording ? -1 : 0}
            aria-hidden={isRecording || undefined}
            placeholder={isSent ? "Message sent…" : placeholder}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              onInteractRef.current?.();
              if (phase === "sent") setPhase("idle");
              if (liveStatus) setLiveStatus("");
              setValue(e.target.value);
            }}
            className={`w-full bg-transparent py-[4px] pl-[7px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#141414] outline-none transition-opacity duration-150 select-text placeholder:text-[#8A8A8A] motion-reduce:transition-none dark:text-[#FAFAFA] dark:placeholder:text-[#808080] ${
              isRecording ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          />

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
                  fill="var(--bar-quiet)"
                />
              ))}
            </svg>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-[5px]">
          <button
            ref={micPillRef}
            type="button"
            disabled={disabled}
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
                stopRecording({ discard: true, announce: true, notify: true });
              }
            }}
            className={`relative z-10 inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 motion-reduce:transition-none dark:focus-visible:outline-white/75 ${
              disabled ? "pointer-events-none" : "cursor-pointer touch-none"
            } ${
              cancelArmed
                ? "bg-[#DC2626] text-white dark:bg-[#CF3040] dark:text-[#FAFAFA]"
                : isRecording
                  ? "bg-[#141414] text-white dark:bg-[#FAFAFA] dark:text-[#141414]"
                  : showSend
                    ? "bg-transparent text-[#666666] [@media(hover:hover)]:hover:bg-[#E2E2E2] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#9A9A9A] dark:[@media(hover:hover)]:hover:bg-[#2E2E2E] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "bg-[#E5E5E5] text-[#262626] [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] dark:bg-[#2C2C2C] dark:text-[#E5E5E5] dark:[@media(hover:hover)]:hover:bg-[#353535] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            }`}
          >
            <Mic
              className={`absolute h-[14px] w-[14px] transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
                isRecording ? "scale-75 opacity-0" : "scale-100 opacity-100"
              }`}
              strokeWidth={2.05}
              aria-hidden="true"
            />

            <span
              aria-hidden="true"
              className={`inline-flex items-center gap-[5px] whitespace-nowrap transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
                isRecording && !cancelArmed
                  ? "scale-100 opacity-100"
                  : "scale-90 opacity-0"
              }`}
            >
              <span
                className={`h-[5px] w-[5px] shrink-0 rounded-full bg-[#EF4444] dark:bg-[#DC2626] ${
                  isRecording && !cancelArmed ? "animate-pulse motion-reduce:animate-none" : ""
                }`}
              />
              <span className="text-[11px] leading-none font-semibold tracking-[-0.01em] tabular-nums">
                {formatTimer(elapsedSec)}
              </span>
              <Check className="h-[12.5px] w-[12.5px] shrink-0" strokeWidth={2.4} />
            </span>

            <Trash2
              className={`absolute h-[13.5px] w-[13.5px] transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
                cancelArmed ? "scale-100 opacity-100" : "scale-75 opacity-0"
              }`}
              strokeWidth={2.1}
              aria-hidden="true"
            />
          </button>

          <button
            type="submit"
            disabled={disabled || !showSend}
            tabIndex={showSend ? 0 : -1}
            aria-hidden={!showSend || undefined}
            aria-label="Send message"
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex h-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#141414] text-white transition-[width,opacity,transform,margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 motion-reduce:transition-none dark:bg-[#FAFAFA] dark:text-[#141414] dark:focus-visible:outline-white/75 ${
              showSend
                ? `w-[30px] scale-100 opacity-100 ${
                    disabled
                      ? "pointer-events-none"
                      : "cursor-pointer [@media(hover:hover)]:hover:scale-[1.05] active:scale-[0.92]"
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
  );
}
