"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface GhostTextAutocompleteProps {
  initialText?: string;
  suggestions?: readonly string[];
  disabled?: boolean;
  onAccept?: (accepted: string, fullText: string) => void;
  onTextChange?: (text: string) => void;
  className?: string;
}

export interface GhostTextAutocompleteHandle {
  acceptAll: () => void;
  acceptWord: () => void;
  dismiss: () => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
interface CharBox { left: number; right: number; top: number; height: number; }
interface WaveState { chars: string[]; startTs: number; durMs: number; }

const DEFAULT_INITIAL = "Great software feels ";
const DEFAULT_SUGGESTIONS: readonly string[] = [
  "calm and direct",
  ", never rushing",
  " and never in the way.",
];
const FALLBACK_CONTINUATIONS: readonly string[] = [
  " with quiet precision.",
  " and effortless clarity.",
  " at the speed of thought.",
];

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  ghost: mkCfg(260, 0.88),
  key: mkCfg(620, 0.56),
  flash: mkCfg(300, 0.88),
  keyVis: mkCfg(380, 0.86),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

/** Splits off the next word (attaching leading punctuation/whitespace cleanly). */
function takeNextWord(ghost: string): [string, string] {
  const m = ghost.match(/^(\s*[,.;:!?—–-]*\s*[^\s]+\s?)/);
  return m ? [m[1], ghost.slice(m[1].length)] : [ghost, ""];
}

function splitGhostWords(ghost: string): string[] {
  const out: string[] = [];
  let rem = ghost;
  while (rem.length > 0) {
    const [chunk, next] = takeNextWord(rem);
    if (!chunk) break;
    out.push(chunk);
    rem = next;
  }
  return out;
}

/** Groups characters into word tokens so line breaks only occur between words while each char animates. */
function tokenizeWords(chars: readonly string[]) {
  const groups: { text: string; start: number; space: boolean }[] = [];
  let i = 0;
  while (i < chars.length) {
    const isSpace = chars[i] === " ";
    const start = i;
    while (i < chars.length && (chars[i] === " ") === isSpace) i++;
    groups.push({ text: chars.slice(start, i).join(""), start, space: isSpace });
  }
  return groups;
}

function pickFallbackGhost(text: string): string {
  const trimmed = text.trimEnd();
  if (!trimmed || /[.!?]$/.test(trimmed)) return "";
  const raw = FALLBACK_CONTINUATIONS[trimmed.length % FALLBACK_CONTINUATIONS.length];
  return /\s$/.test(text) ? raw.trimStart() : raw;
}

export const GhostTextAutocomplete = forwardRef<GhostTextAutocompleteHandle, GhostTextAutocompleteProps>(
  function GhostTextAutocomplete(
    {
      initialText = DEFAULT_INITIAL,
      suggestions = DEFAULT_SUGGESTIONS,
      disabled = false,
      onAccept,
      onTextChange,
      className = "",
    },
    ref
  ) {
    const uid = useId();
    const hintId = `${uid}-hint`;
    const safeSuggestions = suggestions.length > 0 ? suggestions : DEFAULT_SUGGESTIONS;

    const [committed, setCommitted] = useState(initialText);
    const [stageIdx, setStageIdx] = useState(0);
    const [ghost, setGhost] = useState(safeSuggestions[0]);
    const [customMode, setCustomMode] = useState(false);
    const [waveChars, setWaveChars] = useState<string[]>([]);
    const [liveStatus, setLiveStatus] = useState("");

    const dom = useRef({
      editor: null as HTMLDivElement | null,
      input: null as HTMLTextAreaElement | null,
      caret: null as HTMLSpanElement | null,
      caretAnchor: null as HTMLSpanElement | null,
      ghostWordEls: [] as Array<HTMLSpanElement | null>,
      tabKey: null as HTMLButtonElement | null,
      charEls: [] as Array<HTMLSpanElement | null>,
    });

    const sp = useRef({
      ghostP: { p: 1, v: 0, t: 1 },
      tabScale: { p: 1, v: 0, t: 1 },
      tabFlash: { p: 0, v: 0, t: 0 },
      tabVis: { p: 1, v: 0, t: 1 },
    });

    const rt = useRef({
      committed: initialText,
      stageIdx: 0,
      ghost: safeSuggestions[0],
      customMode: false,
      safeSuggestions,
      initialText,
      onAccept,
      onTextChange,
      reduced: false,
      composing: false,
      wave: null as WaveState | null,
      charBoxes: [] as Array<CharBox | null>,
      restCaret: { x: 0, y: 0, h: 20, valid: false },
      nextTimer: null as number | null,
      idleTimer: null as number | null,
      wake: () => {},
    });

    const clearTimers = useCallback(() => {
      const r = rt.current;
      if (r.nextTimer !== null) { window.clearTimeout(r.nextTimer); r.nextTimer = null; }
      if (r.idleTimer !== null) { window.clearTimeout(r.idleTimer); r.idleTimer = null; }
    }, []);

    const measureCaretAndChars = useCallback(() => {
      const d = dom.current, r = rt.current, ed = d.editor;
      if (!ed) return;
      const er = ed.getBoundingClientRect();
      if (er.width <= 0 || er.height <= 0) return;

      if (d.caretAnchor) {
        const ar = d.caretAnchor.getBoundingClientRect();
        if (ar.height > 0) {
          r.restCaret = { x: ar.left - er.left, y: ar.top - er.top, h: ar.height, valid: true };
        }
      }

      if (r.wave) {
        const boxes: Array<CharBox | null> = new Array(r.wave.chars.length).fill(null);
        for (let i = 0; i < r.wave.chars.length; i++) {
          const el = d.charEls[i];
          if (!el) continue;
          const cr = el.getBoundingClientRect();
          if (cr.height > 0) {
            boxes[i] = { left: cr.left - er.left, right: cr.right - er.left, top: cr.top - er.top, height: cr.height };
          }
        }
        r.charBoxes = boxes;
      } else {
        r.charBoxes = [];
      }
    }, []);

    const applyVisuals = useCallback((now: number) => {
      const d = dom.current, s = sp.current, r = rt.current;
      const gp = clamp(s.ghostP.p, 0, 1);

      // Reading-order word-by-word mist unfurl (pure inline spans, 0px wrap shift)
      const gEls = d.ghostWordEls;
      const gLen = gEls.length;
      for (let i = 0; i < gLen; i++) {
        const el = gEls[i];
        if (!el) continue;
        const step = 0.14, win = 0.52, span = win + Math.max(0, gLen - 1) * step;
        const u = clamp((gp * span - i * step) / win, 0, 1);
        const eased = u * u * (3 - 2 * u);
        el.style.opacity = eased.toFixed(3);
        const blur = (1 - eased) * 2.2;
        el.style.filter = blur < 0.06 ? "none" : `blur(${blur.toFixed(2)}px)`;
      }

      if (d.tabKey) {
        const tv = clamp(s.tabVis.p, 0, 1);
        const sc = s.tabScale.p * (0.88 + 0.12 * tv);
        const fl = clamp(s.tabFlash.p, 0, 1);
        d.tabKey.style.opacity = tv.toFixed(3);
        d.tabKey.style.transform = Math.abs(sc - 1) < 0.001 && tv > 0.995
          ? "none"
          : `translate(0px, ${((1 - s.tabScale.p) * 8).toFixed(2)}px) scale(${sc.toFixed(4)})`;
        d.tabKey.style.backgroundColor = fl < 0.01 ? "" : `color-mix(in srgb, var(--gt-ink) ${(fl * 100).toFixed(1)}%, var(--gt-key-bg))`;
        d.tabKey.style.color = fl < 0.01 ? "" : `color-mix(in srgb, var(--gt-bg) ${(fl * 100).toFixed(1)}%, var(--gt-key-fg))`;
      }

      const w = r.wave;
      if (w) {
        const t = clamp((now - w.startTs) / w.durMs, 0, 1);
        const eased = 1 - Math.pow(1 - t, 1.55);
        const len = w.chars.length;
        const front = eased * (len + 3.4);

        for (let i = 0; i < len; i++) {
          const el = d.charEls[i];
          if (!el) continue;
          const p = clamp((front - i) / 2.8, 0, 1);
          const ink = p * p * (3 - 2 * p);
          const crest = Math.exp(-Math.pow((front - i - 0.9) / 2.2, 2));
          el.style.color = ink >= 0.995 ? "var(--gt-ink)" : `color-mix(in srgb, var(--gt-ink) ${(ink * 100).toFixed(1)}%, var(--gt-ghost))`;
          el.style.backgroundColor = crest < 0.025 ? "transparent" : `color-mix(in srgb, var(--gt-ink) ${(crest * 13).toFixed(1)}%, transparent)`;
          el.style.transform = crest < 0.02 ? "none" : `translate(0px, ${(-1.8 * crest).toFixed(2)}px)`;
        }

        // Gliding physics caret surfs the exact leading edge across characters & line wraps
        if (d.caret && r.charBoxes.length > 0) {
          const caretFront = clamp(eased * len, 0, len);
          const idx = Math.min(len - 1, Math.floor(caretFront));
          const frac = caretFront >= len ? 1 : caretFront - idx;
          let box = r.charBoxes[idx];
          if (!box) {
            for (let j = idx; j >= 0 && !box; j--) box = r.charBoxes[j];
          }
          if (box) {
            const cx = lerp(box.left, box.right, frac);
            const cy = box.top + (box.height - r.restCaret.h) / 2;
            d.caret.style.height = `${r.restCaret.h.toFixed(1)}px`;
            d.caret.style.transform = `translate(${cx.toFixed(2)}px, ${cy.toFixed(2)}px)`;
            d.caret.style.opacity = "1";
          }
        }
        return t < 1;
      }

      if (d.caret && r.restCaret.valid) {
        d.caret.style.height = `${r.restCaret.h.toFixed(1)}px`;
        d.caret.style.transform = `translate(${r.restCaret.x.toFixed(2)}px, ${r.restCaret.y.toFixed(2)}px)`;
        d.caret.style.opacity = "";
      }
      return false;
    }, []);

    const flushWave = useCallback(() => {
      const r = rt.current;
      if (!r.wave) return;
      const joined = r.wave.chars.join("");
      r.wave = null;
      r.charBoxes = [];
      r.committed += joined;
      setCommitted(r.committed);
      setWaveChars([]);
    }, []);

    const revealGhost = useCallback((nextText: string) => {
      const r = rt.current;
      r.ghost = nextText;
      setGhost(nextText);
      if (!nextText) return;
      if (r.reduced) {
        sp.current.ghostP = { p: 1, v: 0, t: 1 };
        sp.current.tabVis = { p: 1, v: 0, t: 1 };
        applyVisuals(performance.now());
      } else {
        sp.current.ghostP = { p: 0, v: 0.35, t: 1 };
        sp.current.tabVis = { p: 0, v: 0.5, t: 1 };
        sp.current.tabScale = { p: 1, v: 0, t: 1 };
        sp.current.tabFlash = { p: 0, v: 0, t: 0 };
        r.wake();
      }
    }, [applyVisuals]);

    const scheduleStageGhost = useCallback((nextIdx: number) => {
      const r = rt.current;
      clearTimers();
      const nextText = r.safeSuggestions[nextIdx] ?? "";
      r.stageIdx = nextIdx;
      setStageIdx(nextIdx);
      if (!nextText) { r.ghost = ""; setGhost(""); return; }
      if (r.reduced) revealGhost(nextText);
      else r.nextTimer = window.setTimeout(() => { r.nextTimer = null; revealGhost(nextText); }, 110);
    }, [clearTimers, revealGhost]);

    const acceptChunk = useCallback((mode: "all" | "word") => {
      const r = rt.current;
      flushWave();
      if (!r.ghost) return;
      clearTimers();

      const [accepted, remainder] = mode === "all" ? [r.ghost, ""] : takeNextWord(r.ghost);
      if (!accepted) return;

      if (!r.reduced) {
        if (mode === "all") {
          sp.current.tabScale = { p: 0.84, v: -1.8, t: 1 };
          sp.current.tabFlash = { p: 1, v: 0, t: 0 };
          sp.current.tabVis = { p: 1, v: 0, t: 0 };
        } else {
          sp.current.tabVis.t = remainder ? 1 : 0;
        }
      }

      const fullNext = r.committed + accepted;
      r.ghost = remainder;
      setGhost(remainder);
      r.onAccept?.(accepted, fullNext);
      r.onTextChange?.(fullNext);
      setLiveStatus(`Accepted: ${accepted.trim()}`);

      if (r.reduced) {
        r.committed = fullNext;
        setCommitted(fullNext);
        if (!remainder && !r.customMode && r.stageIdx + 1 <= r.safeSuggestions.length) {
          scheduleStageGhost(r.stageIdx + 1);
        }
        return;
      }

      const chars = Array.from(accepted);
      const durMs = clamp(220 + chars.length * 14, 240, 480);
      dom.current.charEls.length = 0;
      r.wave = { chars, startTs: performance.now(), durMs };
      setWaveChars(chars);
      r.wake();

      if (!remainder && !r.customMode && r.stageIdx + 1 <= r.safeSuggestions.length) {
        r.nextTimer = window.setTimeout(() => {
          r.nextTimer = null;
          scheduleStageGhost(r.stageIdx + 1);
        }, durMs + 20);
      }
    }, [clearTimers, flushWave, scheduleStageGhost]);

    const dismiss = useCallback(() => {
      const r = rt.current;
      clearTimers();
      if (!r.ghost) return;
      r.ghost = "";
      setGhost("");
      sp.current.ghostP.t = 0;
      sp.current.tabVis.t = 0;
      setLiveStatus("Suggestion dismissed");
      r.wake();
    }, [clearTimers]);

    const reset = useCallback(() => {
      const r = rt.current;
      clearTimers();
      r.wave = null;
      r.charBoxes = [];
      r.committed = r.initialText;
      r.stageIdx = 0;
      r.customMode = false;
      setWaveChars([]);
      setCommitted(r.initialText);
      setStageIdx(0);
      setCustomMode(false);
      setLiveStatus("Reset");
      revealGhost(r.safeSuggestions[0] ?? "");
    }, [clearTimers, revealGhost]);

    useLayoutEffect(() => {
      const r = rt.current;
      r.safeSuggestions = safeSuggestions;
      r.initialText = initialText;
      r.onAccept = onAccept;
      r.onTextChange = onTextChange;
    }, [safeSuggestions, initialText, onAccept, onTextChange]);

    useLayoutEffect(() => {
      dom.current.ghostWordEls.length = splitGhostWords(ghost).length;
      measureCaretAndChars();
      applyVisuals(performance.now());
    }, [committed, waveChars, ghost, measureCaretAndChars, applyVisuals]);

    useEffect(() => {
      const ed = dom.current.editor;
      if (!ed || typeof ResizeObserver === "undefined") return;
      const sync = () => {
        if (ed.getBoundingClientRect().width <= 0) return;
        measureCaretAndChars();
        applyVisuals(performance.now());
      };
      const ro = new ResizeObserver(sync);
      ro.observe(ed);
      let alive = true;
      document.fonts?.ready.then(() => { if (alive) sync(); });
      return () => { alive = false; ro.disconnect(); };
    }, [measureCaretAndChars, applyVisuals]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) {
          flushWave();
          sp.current.ghostP = { p: 1, v: 0, t: 1 };
          sp.current.tabScale = { p: 1, v: 0, t: 1 };
          sp.current.tabFlash = { p: 0, v: 0, t: 0 };
          sp.current.tabVis = { p: 1, v: 0, t: 1 };
          measureCaretAndChars();
          applyVisuals(performance.now());
        }
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [applyVisuals, flushWave, measureCaretAndChars]);

    useEffect(() => clearTimers, [clearTimers]);

    // Single demand-driven rAF engine (0% idle CPU when settled)
    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const s = sp.current;
        const spMoving = [
          stepSpring(s.ghostP, SP.ghost, dt, 0.002, 0.01),
          stepSpring(s.tabScale, SP.key, dt, 0.001, 0.008),
          stepSpring(s.tabFlash, SP.flash, dt, 0.004, 0.02),
          stepSpring(s.tabVis, SP.keyVis, dt, 0.003, 0.015),
        ].some(Boolean);
        const waveMoving = applyVisuals(now);
        if (!waveMoving && r.wave) flushWave();
        if (spMoving || waveMoving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyVisuals, flushWave]);

    useImperativeHandle(ref, () => ({
      acceptAll: () => acceptChunk("all"),
      acceptWord: () => acceptChunk("word"),
      dismiss,
      reset,
    }), [acceptChunk, dismiss, reset]);

    const handleInputChange = (nextVal: string) => {
      const r = rt.current;
      flushWave();
      clearTimers();

      const prev = r.committed;
      const prevFull = prev + r.ghost;
      r.committed = nextVal;
      setCommitted(nextVal);
      r.onTextChange?.(nextVal);

      if (r.ghost && nextVal.length > prev.length && prevFull.startsWith(nextVal)) {
        const rem = prevFull.slice(nextVal.length);
        r.ghost = rem;
        setGhost(rem);
        if (!rem && !r.customMode && r.stageIdx + 1 <= r.safeSuggestions.length) {
          scheduleStageGhost(r.stageIdx + 1);
        }
        return;
      }

      if (nextVal === r.initialText) {
        r.customMode = false;
        setCustomMode(false);
        scheduleStageGhost(0);
        return;
      }

      r.customMode = true;
      setCustomMode(true);
      r.ghost = "";
      setGhost("");
      const candidate = pickFallbackGhost(nextVal);
      if (candidate) {
        r.idleTimer = window.setTimeout(() => { r.idleTimer = null; revealGhost(candidate); }, 320);
      }
    };

    const focusInput = () => {
      const el = dom.current.input;
      if (!el || disabled) return;
      el.focus({ preventScroll: true });
      const end = el.value.length;
      try { el.setSelectionRange(end, end); } catch {}
    };

    const fullTextValue = committed + waveChars.join("");
    const wordGroups = tokenizeWords(waveChars);
    const ghostChunks = splitGhostWords(ghost);
    const isFinished = !ghost && waveChars.length === 0 && (fullTextValue !== initialText || (!customMode && stageIdx >= safeSuggestions.length));

    return (
      <div
        ref={(el) => { dom.current.editor = el; }}
        data-testid="ghost-text-autocomplete"
        data-ghost-interactive=""
        onClick={() => { if (!disabled) focusInput(); }}
        className={`relative min-h-[84px] w-[286px] max-w-full rounded-[10px] text-[18px] leading-[1.52] font-normal tracking-[-0.02em] select-none [--gt-bg:#FFFFFF] [--gt-ghost:#A8A8A8] [--gt-ink:#141414] [--gt-key-bg:#EFEFEF] [--gt-key-fg:#666666] dark:[--gt-bg:#141414] dark:[--gt-ghost:#525252] dark:[--gt-ink:#FAFAFA] dark:[--gt-key-bg:#242424] dark:[--gt-key-fg:#969696] ${
          disabled ? "pointer-events-none" : "cursor-text"
        } ${className}`}
      >
        <style>{`@keyframes ld-gt-caret{0%,45%{opacity:1}55%,100%{opacity:0}}.ld-gt-caret{animation:ld-gt-caret 1.05s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.ld-gt-caret{animation:none!important}}`}</style>

        <textarea
          ref={(el) => { dom.current.input = el; }}
          value={fullTextValue}
          disabled={disabled}
          rows={1}
          spellCheck={false}
          aria-label="Ghost-text autocomplete editor"
          aria-describedby={hintId}
          onCompositionStart={() => { rt.current.composing = true; }}
          onCompositionEnd={() => { rt.current.composing = false; }}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (disabled || rt.current.composing || e.nativeEvent.isComposing) return;
            if (e.key === "Tab" && rt.current.ghost) {
              e.preventDefault();
              acceptChunk("all");
            } else if (e.key === "ArrowRight" && rt.current.ghost && e.currentTarget.selectionStart === e.currentTarget.value.length) {
              e.preventDefault();
              acceptChunk("word");
            } else if (e.key === "Escape" && rt.current.ghost) {
              e.preventDefault();
              dismiss();
            } else if (e.key === "Enter" && isFinished) {
              e.preventDefault();
              reset();
            }
          }}
          className="sr-only"
        />

        <span
          ref={(el) => { dom.current.caret = el; }}
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 z-10 w-[1.75px] rounded-full bg-[var(--gt-ink)] ${
            waveChars.length > 0 ? "opacity-100" : "ld-gt-caret"
          }`}
        />

        <p className="m-0 break-words whitespace-pre-wrap">
          <span className="text-[var(--gt-ink)]">{committed}</span>
          {wordGroups.map((g) =>
            g.space ? (
              <span key={g.start} ref={(el) => { dom.current.charEls[g.start] = el; }} className="rounded-[2px] whitespace-pre text-[var(--gt-ghost)]">
                {g.text}
              </span>
            ) : (
              <span key={g.start} className="inline-block whitespace-nowrap">
                {Array.from(g.text).map((ch, k) => (
                  <span
                    key={g.start + k}
                    ref={(el) => { dom.current.charEls[g.start + k] = el; }}
                    className="inline-block rounded-[2px] text-[var(--gt-ghost)]"
                  >
                    {ch}
                  </span>
                ))}
              </span>
            )
          )}
          <span ref={(el) => { dom.current.caretAnchor = el; }} aria-hidden="true" className="inline-block h-[1.12em] w-0 align-[-0.17em]" />
          {ghostChunks.length > 0 ? (
            <span
              onClick={(e) => {
                if (disabled) return;
                e.stopPropagation();
                focusInput();
                acceptChunk("all");
              }}
              className="inline cursor-pointer text-[var(--gt-ghost)] transition-colors duration-150 [@media(hover:hover)]:hover:text-[#787878] dark:[@media(hover:hover)]:hover:text-[#767676]"
            >
              {ghostChunks.map((chunk, idx) => (
                <span key={`${stageIdx}-${idx}-${chunk}`} ref={(el) => { dom.current.ghostWordEls[idx] = el; }}>
                  {chunk}
                </span>
              ))}
            </span>
          ) : null}
          {ghost || waveChars.length > 0 ? (
            <button
              ref={(el) => { dom.current.tabKey = el; }}
              type="button"
              tabIndex={-1}
              disabled={disabled || !ghost}
              aria-label="Accept suggestion"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                if (disabled || !ghost) return;
                e.stopPropagation();
                focusInput();
                acceptChunk("all");
              }}
              className={`ml-[7px] inline-flex h-[20px] -translate-y-[1.5px] items-center justify-center rounded-[5px] bg-[var(--gt-key-bg)] px-[6px] align-baseline font-mono text-[10.5px] leading-none font-medium text-[var(--gt-key-fg)] ring-1 ring-black/[0.07] transition-colors duration-150 dark:ring-0 ${
                ghost
                  ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#E4E4E4] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#303030] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                  : "pointer-events-none"
              }`}
            >
              Tab
            </button>
          ) : isFinished ? (
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              aria-label="Replay suggestion"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                if (disabled) return;
                e.stopPropagation();
                reset();
              }}
              className="ml-[7px] inline-flex h-[20px] w-[20px] -translate-y-[1.5px] cursor-pointer items-center justify-center rounded-[5px] bg-[var(--gt-key-bg)] align-baseline text-[var(--gt-key-fg)] ring-1 ring-black/[0.07] transition-colors duration-150 [@media(hover:hover)]:hover:bg-[#E4E4E4] [@media(hover:hover)]:hover:text-[#141414] dark:ring-0 dark:[@media(hover:hover)]:hover:bg-[#303030] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            >
              <svg viewBox="0 0 12 12" className="h-[10.5px] w-[10.5px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2.5 5.2A3.7 3.7 0 1 1 3.3 8.4" />
                <path d="M2.4 2.7v2.6H5" />
              </svg>
            </button>
          ) : null}
        </p>

        <span id={hintId} className="sr-only">
          Press Tab to accept the full ghost completion, Right Arrow to accept one word, or Escape to dismiss.
        </span>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </span>
      </div>
    );
  }
);
