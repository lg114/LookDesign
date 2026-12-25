"use client";

import React, { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Check, Mic, Trash2, X } from "lucide-react";

type DictationPhase = "idle" | "recording" | "sent";
interface LiveWord { id: number; text: string; }

export interface VoiceTapeDictationHandle {
  startDemoRecording: (onComplete?: () => void) => void;
  triggerDemoSend: (onDone?: () => void) => void;
  reset: () => void;
}

export interface VoiceTapeDictationProps {
  placeholder?: string;
  samplePhrases?: readonly (readonly string[])[];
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

const TAPE_W = 148, TAPE_H = 26, BAR_W = 1.8, BAR_STEP = 4, BAR_COUNT = 39, TAPE_SPEED = 34;
const DECK_H = 26, DECK_MB = 8, PILL_IDLE = 30, PILL_ACTIVE = 70, PILL_CANCEL = 32;
const CANCEL_DRAG_PX = 54, HOLD_TAP_MS = 260;

// Spring channels: [deckOpen, scale, pillW, pillX, tapeEnv]
const SPRING_CFG = [
  [320, 27, 0.005, 0.03],
  [320, 26, 0.0005, 0.002],
  [380, 28, 0.12, 0.3],
  [400, 29, 0.1, 0.3],
  [290, 25, 0.008, 0.05],
] as const;

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 dark:focus-visible:outline-white/75";
const EASE_200 = "duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";
const FACE_TRANS = "transition-[opacity,transform] duration-150 motion-reduce:transition-none";

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const formatTimer = (s: number) => {
  const n = Math.max(0, Math.floor(s));
  return `${Math.floor(n / 60)}:${n % 60 < 10 ? "0" : ""}${n % 60}`;
};
const sampleVoiceLevel = (t: number, seed: number, burst: number) => {
  const syl = Math.sin(t * 7.2 + seed * 1.7) * 0.5 + Math.sin(t * 13.4 - seed * 0.9) * 0.5;
  return clamp(0.14 + burst * 0.52 + Math.max(0, syl) * (0.22 + burst * 0.36) + Math.sin(t * 24.5 + seed * 3.1) * 0.14, 0.08, 1);
};
const barFillColor = (lvl: number, cancelMix: number) => {
  const base = `color-mix(in srgb, var(--bar-peak) ${(clamp(lvl, 0, 1) * 100).toFixed(1)}%, var(--bar-quiet))`;
  return cancelMix <= 0.005 ? base : `color-mix(in srgb, var(--bar-cancel) ${(clamp(cancelMix, 0, 1) * 100).toFixed(1)}%, ${base})`;
};

function LiveTranscriptWord({ text, reducedMotion }: { text: string; reducedMotion: boolean }) {
  const [settled, setSettled] = useState(reducedMotion);
  useEffect(() => {
    if (reducedMotion) { setSettled(true); return; }
    const raf = window.requestAnimationFrame(() => setSettled(true));
    return () => window.cancelAnimationFrame(raf);
  }, [reducedMotion]);
  return (
    <span className={`inline-block transition-[opacity,transform,filter] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${settled ? "translate-y-0 opacity-100 blur-0" : "translate-y-[2.5px] opacity-0 blur-[2px]"}`}>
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
  const domRef = useRef({
    shell: null as HTMLFormElement | null,
    topDeck: null as HTMLDivElement | null,
    input: null as HTMLInputElement | null,
    micPill: null as HTMLButtonElement | null,
    bars: [] as Array<SVGRectElement | null>,
  });

  const [reducedMotion, setReducedMotion] = useState(false);
  const [phase, setPhase] = useState<DictationPhase>("idle");
  const [value, setValue] = useState("");
  const [prefixText, setPrefixText] = useState("");
  const [liveWords, setLiveWords] = useState<LiveWord[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cancelArmed, setCancelArmed] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const stateRef = useRef({
    disabled, reduced: reducedMotion, phase, value, prefixText, liveWords,
    getAudioLevel, onSubmit, onDictationComplete, onInteract,
  });
  const rtRef = useRef({ phraseIdx: 0, wordId: 1, wordTimer: null as number | null, sentTimer: null as number | null, suppressClick: false });
  const dragRef = useRef({ active: false, pointerId: -1, downX: 0, downTime: 0, wasRec: false, moved: false, armed: false });

  const animRef = useRef({
    rafId: 0, lastTime: 0, recordStartMs: 0, lastWholeSec: -1,
    voiceSeed: 0.7, speechBurst: 0, scrollOffset: 0,
    bars: new Array<number>(BAR_COUNT).fill(0.08),
    val: [0, 1, PILL_IDLE, 0, 0],
    vel: [0, 0, 0, 0, 0],
    tgt: [0, 1, PILL_IDLE, 0, 0],
    cancelMix: 0, targetCancelMix: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    Object.assign(stateRef.current, {
      disabled, reduced: reducedMotion, phase, value, prefixText, liveWords,
      getAudioLevel, onSubmit, onDictationComplete, onInteract,
    });
  }, [disabled, reducedMotion, phase, value, prefixText, liveWords, getAudioLevel, onSubmit, onDictationComplete, onInteract]);

  const clearTimers = useCallback(() => {
    const r = rtRef.current;
    if (r.wordTimer !== null) { window.clearTimeout(r.wordTimer); r.wordTimer = null; }
    if (r.sentTimer !== null) { window.clearTimeout(r.sentTimer); r.sentTimer = null; }
  }, []);

  const setIdleTargets = useCallback(() => {
    const a = animRef.current;
    a.tgt = [0, 1, PILL_IDLE, 0, 0];
    a.targetCancelMix = 0; a.speechBurst = 0;
  }, []);

  const paintVisuals = useCallback(() => {
    const a = animRef.current;
    const d = domRef.current;
    const [deckOpen, scale, pillW, pillX, tapeEnv] = a.val;
    if (d.shell) d.shell.style.transform = `scale(${scale.toFixed(4)})`;
    if (d.topDeck) {
      const open = clamp(deckOpen, 0, 1.08);
      d.topDeck.style.height = `${Math.max(0, open * DECK_H).toFixed(2)}px`;
      d.topDeck.style.marginBottom = `${Math.max(0, open * DECK_MB).toFixed(2)}px`;
      d.topDeck.style.opacity = clamp(open * 1.25, 0, 1).toFixed(3);
    }
    if (d.micPill) {
      d.micPill.style.width = `${Math.max(PILL_IDLE, pillW).toFixed(2)}px`;
      d.micPill.style.transform = `translate(${pillX.toFixed(2)}px, 0)`;
    }

    const env = clamp(tapeEnv, 0, 1);
    const flatten = 1 - a.cancelMix * 0.88;
    for (let i = 0; i < BAR_COUNT; i++) {
      const rect = d.bars[i];
      if (!rect) continue;
      const lvl = a.bars[i];
      const h = 2.4 + lvl * 18.2 * env * flatten;
      rect.setAttribute("x", (i * BAR_STEP - a.scrollOffset).toFixed(2));
      rect.setAttribute("y", ((TAPE_H - h) * 0.5).toFixed(2));
      rect.setAttribute("height", h.toFixed(2));
      rect.style.fill = barFillColor(lvl * env, a.cancelMix);
    }
  }, []);

  const snapVisuals = useCallback(() => {
    const a = animRef.current;
    for (let i = 0; i < 5; i++) { a.val[i] = a.tgt[i]; a.vel[i] = 0; }
    a.cancelMix = a.targetCancelMix;
    paintVisuals();
  }, [paintVisuals]);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
      a.lastTime = now;
      const isRec = stateRef.current.phase === "recording";

      if (isRec && a.recordStartMs > 0) {
        const sec = Math.floor((now - a.recordStartMs) / 1000);
        if (sec !== a.lastWholeSec) { a.lastWholeSec = sec; setElapsedSec(sec); }
      }

      if (stateRef.current.reduced) {
        snapVisuals();
        a.rafId = isRec ? window.requestAnimationFrame(tick) : 0;
        return;
      }

      a.speechBurst = Math.max(0.18, a.speechBurst - dt * 1.45);
      if (isRec) {
        a.scrollOffset += dt * TAPE_SPEED;
        const elapsed = (now - a.recordStartMs) / 1000;
        while (a.scrollOffset >= BAR_STEP) {
          a.scrollOffset -= BAR_STEP;
          a.bars.shift();
          a.bars.push(stateRef.current.getAudioLevel
            ? clamp(stateRef.current.getAudioLevel(), 0.08, 1)
            : sampleVoiceLevel(elapsed, a.voiceSeed, a.speechBurst));
        }
      }

      let settled = !isRec && Math.abs(a.cancelMix - a.targetCancelMix) < 0.01;
      for (let i = 0; i < 5; i++) {
        const [k, c, pe, ve] = SPRING_CFG[i];
        const nv = a.vel[i] + ((a.tgt[i] - a.val[i]) * k - a.vel[i] * c) * dt;
        a.val[i] += nv * dt; a.vel[i] = nv;
        if (Math.abs(a.val[i] - a.tgt[i]) >= pe || Math.abs(nv) >= ve) settled = false;
      }
      a.cancelMix += (a.targetCancelMix - a.cancelMix) * (1 - Math.exp(-16 * dt));
      paintVisuals();

      if (settled) { snapVisuals(); a.rafId = 0; return; }
      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintVisuals, snapVisuals]);

  useLayoutEffect(() => { paintVisuals(); }, [paintVisuals]);
  useEffect(() => () => {
    clearTimers();
    if (animRef.current.rafId !== 0) { window.cancelAnimationFrame(animRef.current.rafId); animRef.current.rafId = 0; }
  }, [clearTimers]);

  const resetAll = useCallback(() => {
    clearTimers();
    setCancelArmed(false); setPrefixText(""); setLiveWords([]); setValue(""); setPhase("idle"); setLiveStatus("");
    Object.assign(stateRef.current, { prefixText: "", liveWords: [], value: "", phase: "idle" as DictationPhase });
    setIdleTargets();
    kickLoop();
  }, [clearTimers, setIdleTargets, kickLoop]);

  const stopRecording = useCallback(
    (opts?: { discard?: boolean; announce?: boolean; notify?: boolean; onDone?: () => void }) => {
      const { discard = false, announce = false, notify = true, onDone } = opts ?? {};
      clearTimers(); setCancelArmed(false);
      const s = stateRef.current;
      const prefix = s.prefixText.trim();
      const recognized = s.liveWords.map((w) => w.text).join(" ").trim();
      const nextVal = discard ? prefix : [prefix, recognized].filter(Boolean).join(" ");

      setIdleTargets();
      setValue(nextVal); setPrefixText(""); setLiveWords([]); setPhase("idle");
      Object.assign(s, { value: nextVal, prefixText: "", liveWords: [], phase: "idle" as DictationPhase });
      if (announce) setLiveStatus(discard ? "Recording discarded" : nextVal ? `Transcribed: ${nextVal}` : "Recording stopped");
      if (notify && !discard && nextVal) s.onDictationComplete?.(nextVal);
      kickLoop();
      onDone?.();
    },
    [clearTimers, setIdleTargets, kickLoop]
  );

  const startRecording = useCallback(
    (opts?: { announce?: boolean; notify?: boolean; onComplete?: () => void }) => {
      if (samplePhrases.length === 0) return;
      const { announce = false, notify = true, onComplete } = opts ?? {};
      clearTimers(); setCancelArmed(false); setElapsedSec(0);

      const r = rtRef.current, s = stateRef.current;
      const phrase = samplePhrases[r.phraseIdx++ % samplePhrases.length];
      const existing = s.value.trim();
      const keepPrefix = existing.length > 0 && existing.length <= 18 ? existing : "";
      setPrefixText(keepPrefix); setLiveWords([]);
      s.prefixText = keepPrefix; s.liveWords = [];

      const a = animRef.current;
      a.recordStartMs = performance.now(); a.lastWholeSec = 0;
      a.voiceSeed = 0.7 + r.phraseIdx * 2.13; a.speechBurst = 0.75; a.scrollOffset = 0;
      for (let i = 0; i < BAR_COUNT; i++) {
        a.bars[i] = s.reduced
          ? sampleVoiceLevel(i * 0.14, a.voiceSeed, 0.7) * 0.72
          : 0.08 + (i >= BAR_COUNT - 5 ? (i - (BAR_COUNT - 5)) / 5 : 0) * sampleVoiceLevel(i * 0.11, a.voiceSeed, 0.7) * 0.58;
      }
      a.tgt = [1, s.reduced ? 1 : 1.014, PILL_ACTIVE, 0, 1];
      a.targetCancelMix = 0;

      setPhase("recording"); s.phase = "recording";
      if (announce) setLiveStatus("Recording voice");
      kickLoop();

      let idx = 0;
      const emitWord = () => {
        if (s.phase !== "recording") return;
        const word = phrase[idx++];
        const updated = [...s.liveWords, { id: r.wordId++, text: word }];
        s.liveWords = updated; setLiveWords(updated);
        animRef.current.speechBurst = clamp(0.75 + word.length * 0.055, 0.8, 1.15);

        if (idx < phrase.length) {
          r.wordTimer = window.setTimeout(emitWord, s.reduced ? 260 : 370 + Math.min(word.length, 8) * 26);
        } else {
          r.wordTimer = window.setTimeout(() => {
            r.wordTimer = null;
            if (s.phase === "recording" && !dragRef.current.active) {
              stopRecording({ discard: false, announce, notify, onDone: onComplete });
            }
          }, s.reduced ? 300 : 620);
        }
      };
      r.wordTimer = window.setTimeout(emitWord, s.reduced ? 160 : 340);
    },
    [clearTimers, kickLoop, samplePhrases, stopRecording]
  );

  const triggerSend = useCallback(
    (opts?: { announce?: boolean; notify?: boolean; onDone?: () => void }) => {
      const { announce = false, notify = true, onDone } = opts ?? {};
      const s = stateRef.current;
      const trimmed = s.value.trim();
      if (!trimmed) return;
      clearTimers();
      if (notify) s.onSubmit?.(trimmed);
      setValue(""); s.value = ""; setPrefixText(""); setLiveWords([]);
      setPhase("sent"); s.phase = "sent";
      if (announce) setLiveStatus("Sent");
      rtRef.current.sentTimer = window.setTimeout(() => {
        rtRef.current.sentTimer = null;
        setPhase("idle"); s.phase = "idle";
        if (announce) setLiveStatus("");
        onDone?.();
      }, 880);
    },
    [clearTimers]
  );

  useEffect(() => {
    if (!disabled) return;
    dragRef.current.active = false; dragRef.current.pointerId = -1; dragRef.current.armed = false;
    resetAll();
  }, [disabled, resetAll]);

  useImperativeHandle(
    ref,
    () => ({
      startDemoRecording: (onComplete) => startRecording({ announce: false, notify: false, onComplete }),
      triggerDemoSend: (onDone) => triggerSend({ announce: false, notify: false, onDone }),
      reset: resetAll,
    }),
    [resetAll, startRecording, triggerSend]
  );

  const handleMicPointerDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const s = stateRef.current;
    if (s.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.stopPropagation(); s.onInteract?.();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const wasRec = s.phase === "recording";
    dragRef.current = { active: true, pointerId: e.pointerId, downX: e.clientX, downTime: performance.now(), wasRec, moved: false, armed: false };
    rtRef.current.suppressClick = true;
    if (!wasRec) startRecording({ announce: true, notify: true });
  }, [startRecording]);

  const handleMicPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId || d.wasRec || stateRef.current.phase !== "recording") return;
    const rawDx = e.clientX - d.downX;
    if (Math.abs(rawDx) > 5) d.moved = true;
    const leftPull = clamp(-rawDx, 0, CANCEL_DRAG_PX * 1.45);
    const progress = clamp(leftPull / CANCEL_DRAG_PX, 0, 1);
    const armed = progress >= 0.82;

    const a = animRef.current;
    a.tgt[3] = -Math.min(leftPull * 0.48, 30);
    a.tgt[2] = armed ? PILL_CANCEL : PILL_ACTIVE - (PILL_ACTIVE - PILL_CANCEL) * progress * 0.65;
    a.targetCancelMix = progress;
    kickLoop();
    if (armed !== d.armed) { d.armed = armed; setCancelArmed(armed); }
  }, [kickLoop]);

  const endMicGesture = useCallback((e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    d.active = false; d.pointerId = -1;

    if (d.wasRec) { stopRecording({ discard: false, announce: true, notify: true }); return; }
    if (stateRef.current.phase !== "recording") {
      animRef.current.tgt[3] = 0; animRef.current.targetCancelMix = 0; setCancelArmed(false); kickLoop(); return;
    }
    if (cancelled || d.armed) { stopRecording({ discard: true, announce: true, notify: true }); return; }
    if (performance.now() - d.downTime < HOLD_TAP_MS && !d.moved) {
      animRef.current.tgt[3] = 0; animRef.current.tgt[2] = PILL_ACTIVE; animRef.current.targetCancelMix = 0; kickLoop(); return;
    }
    stopRecording({ discard: false, announce: true, notify: true });
  }, [stopRecording, kickLoop]);

  const isRecording = phase === "recording";
  const isSent = phase === "sent";
  const hasText = value.trim().length > 0;
  const showSend = phase === "idle" && hasText;
  const hasLiveTranscript = Boolean(prefixText) || liveWords.length > 0;

  const shellTone = cancelArmed
    ? "bg-[#FEE2E2] dark:bg-[#2C1B1E]"
    : isRecording
      ? "bg-[#EFEFEF] dark:bg-[#252525]"
      : hasText
        ? "bg-[#F1F1F1] focus-within:bg-[#EBEBEB] dark:bg-[#232323] dark:focus-within:bg-[#272727]"
        : "bg-[#F4F4F4] focus-within:bg-[#EDEDED] dark:bg-[#1E1E1E] dark:focus-within:bg-[#262626]";

  return (
    <form
      ref={(el) => { domRef.current.shell = el; }}
      onSubmit={(e) => {
        e.preventDefault();
        const s = stateRef.current;
        if (s.disabled) return;
        s.onInteract?.();
        if (s.phase === "idle" && s.value.trim().length > 0) {
          domRef.current.input?.blur(); triggerSend({ announce: true, notify: true });
        }
      }}
      data-testid="voice-tape-form"
      data-phase={phase}
      className={`relative flex w-[274px] max-w-full flex-col rounded-[22px] p-[8px] transition-colors select-none [--bar-quiet:#A3A3A3] [--bar-peak:#141414] [--bar-cancel:#DC2626] dark:[--bar-quiet:#878787] dark:[--bar-peak:#FAFAFA] dark:[--bar-cancel:#F87171] ${EASE_200} ${shellTone} ${className}`}
    >
      <div ref={(el) => { domRef.current.topDeck = el; }} aria-hidden={!isRecording} className="mb-0 h-0 w-full overflow-hidden px-[7px] opacity-0">
        <div className="flex h-[26px] w-full items-center justify-end overflow-hidden whitespace-nowrap text-[13px] leading-[1.45] tracking-[-0.01em]">
          <div className="inline-flex min-w-full items-center">
            {!hasLiveTranscript ? (
              <span className="text-[#7A7A7A] dark:text-[#858585]">Listening…</span>
            ) : (
              <>
                {prefixText && <span className="mr-[4px] text-[#595959] dark:text-[#B5B5B5]">{prefixText}</span>}
                {liveWords.map((w, idx) => (
                  <React.Fragment key={w.id}>
                    {idx > 0 && <span className="inline-block w-[3.5px]" />}
                    <span className={cancelArmed ? "text-[#DC2626]/80 transition-colors duration-150 dark:text-[#FCA5A5]/75" : "text-[#141414] transition-colors duration-150 dark:text-[#FAFAFA]"}>
                      <LiveTranscriptWord text={w.text} reducedMotion={reducedMotion} />
                    </span>
                  </React.Fragment>
                ))}
                <span aria-hidden="true" className={`ml-[2px] inline-block h-[13px] w-[1.5px] shrink-0 rounded-full ${isRecording ? "animate-pulse motion-reduce:animate-none " : ""}${cancelArmed ? "bg-[#DC2626] dark:bg-[#F87171]" : "bg-[#141414]/75 dark:bg-[#FAFAFA]/75"}`} />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="relative flex w-full items-center gap-[8px]">
        <button
          type="button"
          disabled={disabled || !isRecording}
          tabIndex={isRecording ? 0 : -1}
          aria-hidden={!isRecording || undefined}
          aria-label="Cancel recording"
          onClick={(e) => {
            e.stopPropagation();
            if (stateRef.current.disabled || stateRef.current.phase !== "recording") return;
            stateRef.current.onInteract?.();
            stopRecording({ discard: true, announce: true, notify: true });
          }}
          className={`inline-flex h-[28px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E2E2E2] text-[#555555] transition-[width,opacity,transform,margin,background-color,color] dark:bg-[#323232] dark:text-[#B8B8B8] ${EASE_200} ${FOCUS_RING} ${
            isRecording
              ? `w-[28px] scale-100 opacity-100 ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#D6D6D6] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#3C3C3C] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"}`
              : "pointer-events-none -mr-[8px] w-0 scale-75 opacity-0"
          }`}
        >
          <X className="h-[13px] w-[13px]" strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div className="relative flex min-h-[30px] flex-1 items-center overflow-hidden">
          <label htmlFor={inputId} className="sr-only">Voice or text message</label>
          <input
            ref={(el) => { domRef.current.input = el; }}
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
              stateRef.current.onInteract?.();
              if (phase === "sent") setPhase("idle");
              if (liveStatus) setLiveStatus("");
              setValue(e.target.value);
            }}
            className={`w-full bg-transparent py-[4px] pl-[7px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#141414] outline-none transition-opacity duration-150 select-text placeholder:text-[#8A8A8A] motion-reduce:transition-none dark:text-[#FAFAFA] dark:placeholder:text-[#808080] ${isRecording ? "pointer-events-none opacity-0" : "opacity-100"}`}
          />

          <div aria-hidden={!isRecording} className={`pointer-events-none absolute inset-0 flex items-center transition-opacity ${EASE_200} ${isRecording ? "opacity-100" : "opacity-0"}`}>
            <svg viewBox={`0 0 ${TAPE_W} ${TAPE_H}`} preserveAspectRatio="none" className="h-[26px] w-full [mask-image:linear-gradient(90deg,transparent_0%,black_12%,black_90%,transparent_100%)]">
              {Array.from({ length: BAR_COUNT }, (_, idx) => (
                <rect key={idx} ref={(el) => { domRef.current.bars[idx] = el; }} x={idx * BAR_STEP} y={(TAPE_H - 2.4) * 0.5} width={BAR_W} height={2.4} rx={BAR_W * 0.5} fill="var(--bar-quiet)" />
              ))}
            </svg>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-[5px]">
          <button
            ref={(el) => { domRef.current.micPill = el; }}
            type="button"
            disabled={disabled}
            aria-pressed={isRecording}
            aria-label={cancelArmed ? "Release to cancel recording" : isRecording ? "Finish recording" : "Dictate message"}
            onPointerDown={handleMicPointerDown}
            onPointerMove={handleMicPointerMove}
            onPointerUp={(e) => endMicGesture(e, false)}
            onPointerCancel={(e) => endMicGesture(e, true)}
            onClick={(e) => {
              e.stopPropagation();
              if (rtRef.current.suppressClick) { rtRef.current.suppressClick = false; return; }
              const s = stateRef.current;
              if (s.disabled) return;
              s.onInteract?.();
              if (s.phase === "recording") stopRecording({ discard: false, announce: true, notify: true });
              else startRecording({ announce: true, notify: true });
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && stateRef.current.phase === "recording") {
                e.preventDefault(); e.stopPropagation();
                stopRecording({ discard: true, announce: true, notify: true });
              }
            }}
            className={`relative z-10 inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-[background-color,color] ${EASE_200} ${FOCUS_RING} ${disabled ? "pointer-events-none" : "cursor-pointer touch-none"} ${
              cancelArmed
                ? "bg-[#DC2626] text-white dark:bg-[#CF3040] dark:text-[#FAFAFA]"
                : isRecording
                  ? "bg-[#141414] text-white dark:bg-[#FAFAFA] dark:text-[#141414]"
                  : showSend
                    ? "bg-transparent text-[#666666] [@media(hover:hover)]:hover:bg-[#E2E2E2] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#9A9A9A] dark:[@media(hover:hover)]:hover:bg-[#2E2E2E] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "bg-[#E5E5E5] text-[#262626] [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] dark:bg-[#2C2C2C] dark:text-[#E5E5E5] dark:[@media(hover:hover)]:hover:bg-[#353535] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            }`}
          >
            <Mic className={`absolute h-[14px] w-[14px] ${FACE_TRANS} ${isRecording ? "scale-75 opacity-0" : "scale-100 opacity-100"}`} strokeWidth={2.05} aria-hidden="true" />
            <span aria-hidden="true" className={`inline-flex items-center gap-[5px] whitespace-nowrap ${FACE_TRANS} ${isRecording && !cancelArmed ? "scale-100 opacity-100" : "scale-90 opacity-0"}`}>
              <span className={`h-[5px] w-[5px] shrink-0 rounded-full bg-[#EF4444] dark:bg-[#DC2626] ${isRecording && !cancelArmed ? "animate-pulse motion-reduce:animate-none" : ""}`} />
              <span className="text-[11px] leading-none font-semibold tracking-[-0.01em] tabular-nums">{formatTimer(elapsedSec)}</span>
              <Check className="h-[12.5px] w-[12.5px] shrink-0" strokeWidth={2.4} />
            </span>
            <Trash2 className={`absolute h-[13.5px] w-[13.5px] ${FACE_TRANS} ${cancelArmed ? "scale-100 opacity-100" : "scale-75 opacity-0"}`} strokeWidth={2.1} aria-hidden="true" />
          </button>

          <button
            type="submit"
            disabled={disabled || !showSend}
            tabIndex={showSend ? 0 : -1}
            aria-hidden={!showSend || undefined}
            aria-label="Send message"
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex h-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#141414] text-white transition-[width,opacity,transform,margin] dark:bg-[#FAFAFA] dark:text-[#141414] ${EASE_200} ${FOCUS_RING} ${
              showSend
                ? `w-[30px] scale-100 opacity-100 ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:scale-[1.05] active:scale-[0.92]"}`
                : "pointer-events-none -ml-[5px] w-0 scale-75 opacity-0"
            }`}
          >
            <ArrowUp className="h-[14px] w-[14px]" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </form>
  );
}
