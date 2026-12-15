import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Voice Tape Dictation input capsule that cleanly separates real-time speech recognition from audio controls across a spring-expanding two-row layout: while recording, a dedicated top transcript row unfolds upward to stream live recognized words in pure clean typography (zero wave clutter beside letters), while the persistent bottom row simultaneously morphs into [Cancel X | 60fps right-to-left scrolling vertical voice tape | spring-morphed white live pill (pulsing crimson dot + tabular timer + Check)] with dual tap-to-toggle and hold-and-slide-left-to-cancel gestures. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing input/composer primitives, and whether Web Speech API / Whisper streaming / Web Audio AnalyserNode is already wired) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to connect real streaming speech recognition + Web Audio mic levels (getAudioLevel) or keep built-in demo phrases for prototyping, and (b) whether the input text should be controlled (value/onChange) or managed internally. Wait for my go-ahead.

1. Pure-Flat Dual-Row Capsule, Live Transcript Deck & Scrolling Tape (zero borders or inset highlights)
- Outer capsule shell (w-[274px] max-w-full, rounded-[22px], p-[8px], flex-col):
  - Flat tonal steps: #1E1E1E idle empty, #232323 idle with text (#262626–#272727 focus-within), #252525 while recording (subtle inhale spring 1 -> 1.014), and #2C1B1E when slide-cancel is armed.
- Top live-transcript row (h: 0 -> 26px, mb: 0 -> 8px via 2nd-order spring; px-[7px] aligned cleanly to the idle input baseline at 15px from capsule edge):
  - Shows subtle "Listening…" (#858585) before the first word arrives, then streams live recognized words with a crisp 250ms soft-ink reveal (opacity 0->1, translateY 2.5px->0, blur 2px->0) followed by a quiet 1.5px blinking caret; tints muted rose (#FCA5A5/75) when slide-cancel is armed.
- Persistent bottom row (keeps the exact same Mic button mounted across states so pointer capture never breaks):
  - Left Cancel button (28×28px rounded-full bg-[#323232] text-[#B8B8B8] X icon) unfolds smoothly only while recording.
  - Center slot crossfades cleanly between the editable idle <input> and a 60fps right-to-left scrolling vertical voice tape (SVG viewBox 0 0 148 26, 39 rounded 1.8px bars at 4px pitch, CSS edge fade mask, luminance #878787 -> #FAFAFA pulsing in sync with each recognized word or real getAudioLevel()).
  - Right morphing Mic Pill (h-[30px] rounded-full) springs imperatively (30px idle <-> 70px recording <-> 32px cancel-armed), crossfading between Mic icon, live pill face ([5px pulsing #DC2626 dot · tabular 0:00 · Check] on #FAFAFA with #141414 ink), and Trash2 on #CF3040 when cancel-armed.
  - Contextual white ArrowUp Send button (30×30px bg-[#FAFAFA] text-[#141414]) appears beside the ghost Mic when text is ready.

2. Dual Tap / Hold / Slide-Left-to-Cancel Physics & Accessibility
- Single demand-driven rAF loop drives top transcript deck open (k=320, c=27), capsule inhale scale (k=320, c=26), pill width (k=380, c=28), pill rubber-band X (k=400, c=29), tape envelope (k=290, c=25), cancel flatten/tint smoothing, and sub-pixel tape scroll (dt clamped <= 32ms; stops cleanly at rest). Initialize imperative height/width/transform in useLayoutEffect with zero JSX inline style conflicts.
- Pointer state machine on the Mic Pill (pointer capture + touch-none):
  - Pointer down starts recording immediately (0ms response).
  - Sliding left up to 54px rubber-bands the pill leftward, shrinks width toward 32px, flattens tape bars by 88%, and tints bars toward #F87171; crossing 82% arms cancel and discards on release.
  - Quick tap (< 260ms, < 5px drag) latches hands-free recording; holding longer keeps recording past the final demo word until release (commits text) or slide-cancel (discards).
  - Keyboard: Enter/Space toggles recording, Escape discards; sr-only role="status" aria-live="polite" announces manual state changes; prefers-reduced-motion disables oscillation and springs cleanly.

3. Check
- Tapping or holding Mic smoothly unfolds the top live-transcript row where recognized words appear in real time while the bottom row rolls a synced voice tape and morphs the right pill to [● 0:00 ✓]; finishing folds the bottom rail smoothly back to a 46px single-row input keeping the exact recognized text editable and ready to send.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowUp, Check, Mic, Trash2, X } from "lucide-react";

export interface VoiceTapeDictationProps {
  placeholder?: string;
  /** Demo phrases streamed word-by-word when no live speech recognition stream is connected. */
  samplePhrases?: readonly (readonly string[])[];
  /** Optional real-time normalized microphone level reader (0..1), e.g. from Web Audio AnalyserNode. */
  getAudioLevel?: () => number;
  onSubmit?: (text: string) => void;
  onDictationComplete?: (text: string) => void;
  className?: string;
}

type DictationPhase = "idle" | "recording" | "sent";

interface LiveWord {
  id: number;
  text: string;
}

const DEFAULT_PHRASES: readonly (readonly string[])[] = [
  ["Keep", "surfaces", "pure", "flat"],
  ["Tighten", "spring", "damping", "slightly"],
  ["Ship", "the", "voice", "input", "today"],
];

const TAPE_W = 148;
const TAPE_H = 26;
const BAR_W = 1.8;
const BAR_STEP = 4;
const BAR_COUNT = 39;
const TAPE_SPEED_PX = 34;

const TRANSCRIPT_DECK_H = 26;
const TRANSCRIPT_DECK_MB = 8;

const PILL_IDLE_W = 30;
const PILL_ACTIVE_W = 70;
const PILL_CANCEL_W = 32;

const CANCEL_DRAG_PX = 54;
const HOLD_TAP_THRESHOLD_MS = 260;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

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
  return \`\${mins}:\${secs < 10 ? "0" : ""}\${secs}\`;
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
  const baseLum = Math.round(135 + level * 115);
  const r = Math.round(baseLum + (248 - baseLum) * cancelMix);
  const g = Math.round(baseLum + (113 - baseLum) * cancelMix);
  const b = Math.round(baseLum + (113 - baseLum) * cancelMix);
  return \`rgb(\${r}, \${g}, \${b})\`;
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
      className={\`inline-block transition-[opacity,transform,filter] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
        settled
          ? "translate-y-0 opacity-100 blur-0"
          : "translate-y-[2.5px] opacity-0 blur-[2px]"
      }\`}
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
  className = "",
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

  const reducedRef = useRef(reducedMotion);
  const phaseRef = useRef<DictationPhase>(phase);
  const valueRef = useRef(value);
  const prefixTextRef = useRef(prefixText);
  const liveWordsRef = useRef(liveWords);
  const audioLevelRef = useRef(getAudioLevel);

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
      shellRef.current.style.transform = \`scale(\${a.scale.toFixed(4)})\`;
    }
    if (topDeckRef.current) {
      const open = clamp(a.deckOpen, 0, 1.08);
      const h = Math.max(0, open * TRANSCRIPT_DECK_H);
      const mb = Math.max(0, open * TRANSCRIPT_DECK_MB);
      topDeckRef.current.style.height = \`\${h.toFixed(2)}px\`;
      topDeckRef.current.style.marginBottom = \`\${mb.toFixed(2)}px\`;
      topDeckRef.current.style.opacity = clamp(open * 1.25, 0, 1).toFixed(3);
    }
    if (micPillRef.current) {
      micPillRef.current.style.width = \`\${Math.max(PILL_IDLE_W, a.pillW).toFixed(2)}px\`;
      micPillRef.current.style.transform = \`translate3d(\${a.pillX.toFixed(2)}px, 0, 0)\`;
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
      rect.setAttribute("fill", barFillColor(lvl * env, a.cancelMix));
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
    (discard = false) => {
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
      setLiveStatus(
        discard
          ? "Recording discarded"
          : nextValue
            ? \`Transcribed: \${nextValue}\`
            : "Recording stopped"
      );
      if (!discard && nextValue) onDictationComplete?.(nextValue);
      kickLoop();
    },
    [clearActionTimers, kickLoop, onDictationComplete]
  );

  const startRecording = useCallback(() => {
    if (samplePhrases.length === 0) return;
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
    setLiveStatus("Recording voice");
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
            stopRecording(false);
          }
        }, reducedRef.current ? 300 : 620);
      }
    };

    wordTimerRef.current = window.setTimeout(emitNextWord, reducedRef.current ? 160 : 340);
  }, [clearActionTimers, kickLoop, samplePhrases, stopRecording]);

  const handleMicPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }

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
        startRecording();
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

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      d.active = false;
      d.pointerId = -1;

      const elapsed = performance.now() - d.downTime;
      const shouldDiscard = cancelled || d.armed;

      if (d.wasAlreadyRecording) {
        stopRecording(false);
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
        stopRecording(true);
        return;
      }

      if (elapsed < HOLD_TAP_THRESHOLD_MS && !d.moved) {
        animRef.current.targetPillX = 0;
        animRef.current.targetPillW = PILL_ACTIVE_W;
        animRef.current.targetCancelMix = 0;
        kickLoop();
        return;
      }

      stopRecording(false);
    },
    [stopRecording, kickLoop]
  );

  const handleMicClick = useCallback(() => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (phaseRef.current === "recording") {
      stopRecording(false);
    } else {
      startRecording();
    }
  }, [startRecording, stopRecording]);

  const handleFormSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const trimmed = valueRef.current.trim();
      if (phaseRef.current !== "idle" || !trimmed) return;

      clearActionTimers();
      inputRef.current?.blur();
      onSubmit?.(trimmed);
      setValue("");
      valueRef.current = "";
      setPhase("sent");
      phaseRef.current = "sent";
      setLiveStatus("Sent");

      sentTimerRef.current = window.setTimeout(() => {
        sentTimerRef.current = null;
        setPhase("idle");
        phaseRef.current = "idle";
        setLiveStatus("");
      }, 880);
    },
    [clearActionTimers, onSubmit]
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
    <div className={\`inline-flex items-center justify-center select-none \${className}\`}>
      <form
        ref={shellRef}
        onSubmit={handleFormSubmit}
        className={\`relative flex w-[274px] max-w-full flex-col rounded-[22px] p-[8px] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none \${shellToneClass}\`}
      >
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
                    className={\`ml-[2px] inline-block h-[13px] w-[1.5px] shrink-0 rounded-full animate-pulse motion-reduce:animate-none \${
                      cancelArmed ? "bg-[#F87171]" : "bg-[#FAFAFA]/75"
                    }\`}
                  />
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative flex w-full items-center gap-[8px]">
          <button
            type="button"
            disabled={!isRecording}
            tabIndex={isRecording ? 0 : -1}
            aria-hidden={!isRecording || undefined}
            aria-label="Cancel recording"
            onClick={() => stopRecording(true)}
            className={\`inline-flex h-[28px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#323232] text-[#B8B8B8] transition-[width,opacity,transform,margin,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
              isRecording
                ? "w-[28px] scale-100 cursor-pointer opacity-100 [@media(hover:hover)]:hover:bg-[#3C3C3C] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                : "pointer-events-none -mr-[8px] w-0 scale-75 opacity-0"
            }\`}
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
              tabIndex={isRecording ? -1 : 0}
              aria-hidden={isRecording || undefined}
              placeholder={isSent ? "Message sent…" : placeholder}
              onChange={(e) => {
                if (phase === "sent") setPhase("idle");
                if (liveStatus) setLiveStatus("");
                setValue(e.target.value);
              }}
              className={\`w-full bg-transparent py-[4px] pl-[7px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA] outline-none transition-opacity duration-150 select-text placeholder:text-[#808080] motion-reduce:transition-none \${
                isRecording ? "pointer-events-none opacity-0" : "opacity-100"
              }\`}
            />

            <div
              aria-hidden={!isRecording}
              className={\`pointer-events-none absolute inset-0 flex items-center transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
                isRecording ? "opacity-100" : "opacity-0"
              }\`}
            >
              <svg
                viewBox={\`0 0 \${TAPE_W} \${TAPE_H}\`}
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

          <div className="relative flex shrink-0 items-center gap-[5px]">
            <button
              ref={micPillRef}
              type="button"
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
                  stopRecording(true);
                }
              }}
              className={\`relative z-10 inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer touch-none items-center justify-center overflow-hidden rounded-full transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
                cancelArmed
                  ? "bg-[#CF3040] text-[#FAFAFA]"
                  : isRecording
                    ? "bg-[#FAFAFA] text-[#141414]"
                    : showSend
                      ? "bg-transparent text-[#9A9A9A] [@media(hover:hover)]:hover:bg-[#2E2E2E] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                      : "bg-[#2C2C2C] text-[#E5E5E5] [@media(hover:hover)]:hover:bg-[#353535] [@media(hover:hover)]:hover:text-[#FAFAFA]"
              }\`}
            >
              <Mic
                className={\`absolute h-[14px] w-[14px] transition-[opacity,transform] duration-150 motion-reduce:transition-none \${
                  isRecording ? "scale-75 opacity-0" : "scale-100 opacity-100"
                }\`}
                strokeWidth={2.05}
                aria-hidden="true"
              />

              <span
                aria-hidden="true"
                className={\`inline-flex items-center gap-[5px] whitespace-nowrap transition-[opacity,transform] duration-150 motion-reduce:transition-none \${
                  isRecording && !cancelArmed
                    ? "scale-100 opacity-100"
                    : "scale-90 opacity-0"
                }\`}
              >
                <span className="h-[5px] w-[5px] shrink-0 rounded-full bg-[#DC2626] animate-pulse motion-reduce:animate-none" />
                <span className="text-[11px] leading-none font-semibold tracking-[-0.01em] tabular-nums">
                  {formatTimer(elapsedSec)}
                </span>
                <Check className="h-[12.5px] w-[12.5px] shrink-0" strokeWidth={2.4} />
              </span>

              <Trash2
                className={\`absolute h-[13.5px] w-[13.5px] transition-[opacity,transform] duration-150 motion-reduce:transition-none \${
                  cancelArmed ? "scale-100 opacity-100" : "scale-75 opacity-0"
                }\`}
                strokeWidth={2.1}
                aria-hidden="true"
              />
            </button>

            <button
              type="submit"
              disabled={!showSend}
              tabIndex={showSend ? 0 : -1}
              aria-hidden={!showSend || undefined}
              aria-label="Send message"
              className={\`inline-flex h-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FAFAFA] text-[#141414] transition-[width,opacity,transform,margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
                showSend
                  ? "w-[30px] scale-100 cursor-pointer opacity-100 [@media(hover:hover)]:hover:scale-[1.05] active:scale-[0.92]"
                  : "pointer-events-none -ml-[5px] w-0 scale-75 opacity-0"
              }\`}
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
`,
};
