"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";

export type DiffViewMode = "before" | "diff" | "after";

export interface InlineDiffMorphHandle {
  setMode: (mode: DiffViewMode) => void;
  nextMode: () => void;
  reset: () => void;
}

export interface InlineDiffMorphProps {
  before?: string;
  after?: string;
  mode?: DiffViewMode;
  defaultMode?: DiffViewMode;
  onModeChange?: (mode: DiffViewMode) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<InlineDiffMorphHandle>;
}

type DiffKind = "equal" | "remove" | "add";
interface DiffToken { id: string; text: string; kind: DiffKind; isPunct: boolean; }

const DEFAULT_BEFORE = "Write copy that feels really clear and calm.";
const DEFAULT_AFTER = "Write copy that feels clear and effortless.";
const MODE_CYCLE: readonly DiffViewMode[] = ["before", "diff", "after"];
const MODE_LABEL: Record<DiffViewMode, string> = { before: "original", diff: "diff", after: "revised" };
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const PUNCT_RE = /^[.,!?;:)\]}"']+$/;

function diffWords(beforeText: string, afterText: string): DiffToken[] {
  const a = beforeText.match(/[.,!?;:()\[\]"'—–-]+|[^\s.,!?;:()\[\]"'—–-]+/g) ?? [];
  const b = afterText.match(/[.,!?;:()\[\]"'—–-]+|[^\s.,!?;:()\[\]"'—–-]+/g) ?? [];
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const raw: { text: string; kind: DiffKind }[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { raw.push({ text: a[i++], kind: "equal" }); j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) raw.push({ text: a[i++], kind: "remove" });
    else raw.push({ text: b[j++], kind: "add" });
  }
  while (i < m) raw.push({ text: a[i++], kind: "remove" });
  while (j < n) raw.push({ text: b[j++], kind: "add" });
  return raw.map((t, idx) => ({ id: `${idx}-${t.kind}-${t.text}`, text: t.text, kind: t.kind, isPunct: PUNCT_RE.test(t.text) }));
}

export function InlineDiffMorph({
  before = DEFAULT_BEFORE,
  after = DEFAULT_AFTER,
  mode: controlledMode,
  defaultMode = "diff",
  onModeChange,
  disabled = false,
  className = "",
  ref,
}: InlineDiffMorphProps) {
  const [internalMode, setInternalMode] = useState<DiffViewMode>(defaultMode);
  const mode = controlledMode !== undefined ? controlledMode : internalMode;
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tokenWidths, setTokenWidths] = useState<Record<string, number>>({});
  const [liveStatus, setLiveStatus] = useState("");

  const tokens = useMemo(() => diffWords(before, after), [before, after]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const probeRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const stateRef = useRef({ mode, onModeChange });

  useEffect(() => { stateRef.current = { mode, onModeChange }; }, [mode, onModeChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const measureTokens = useCallback(() => {
    const next: Record<string, number> = {};
    for (const tok of tokens) {
      if (tok.kind === "equal") continue;
      const el = probeRefs.current[tok.id];
      if (!el) continue;
      const w = Math.ceil(el.getBoundingClientRect().width * 10) / 10;
      if (w <= 0) return;
      next[tok.id] = w;
    }
    setTokenWidths((prev) => {
      const nk = Object.keys(next);
      if (Object.keys(prev).length !== nk.length || nk.some((k) => Math.abs((prev[k] ?? -1) - next[k]) > 0.25)) return next;
      return prev;
    });
  }, [tokens]);

  useLayoutEffect(() => { measureTokens(); }, [measureTokens]);

  useEffect(() => {
    let alive = true;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { if (alive) measureTokens(); }) : null;
    if (ro && rootRef.current) ro.observe(rootRef.current);
    document.fonts?.ready?.then(() => { if (alive) measureTokens(); });
    return () => { alive = false; ro?.disconnect(); };
  }, [measureTokens]);

  const selectMode = useCallback((next: DiffViewMode, announce = false) => {
    stateRef.current.mode = next;
    if (controlledMode === undefined) setInternalMode(next);
    stateRef.current.onModeChange?.(next);
    if (announce) setLiveStatus(`Showing ${MODE_LABEL[next]} text`);
  }, [controlledMode]);

  const cycleMode = useCallback((announce = false) => {
    selectMode(MODE_CYCLE[(MODE_CYCLE.indexOf(stateRef.current.mode) + 1) % MODE_CYCLE.length], announce);
  }, [selectMode]);

  useImperativeHandle(
    ref,
    () => ({
      setMode: (next) => selectMode(next, false),
      nextMode: () => cycleMode(false),
      reset: () => selectMode(defaultMode, false),
    }),
    [cycleMode, defaultMode, selectMode]
  );

  const isDiff = mode === "diff", isBefore = mode === "before", isAfter = mode === "after";
  const tBase = reducedMotion ? "none" : `320ms ${EASE}`;
  const isVisible = (tok: DiffToken) => (tok.kind === "equal" ? true : tok.kind === "remove" ? !isAfter : !isBefore);
  const activeCopy = isBefore ? before : after;

  return (
    <div
      ref={rootRef}
      data-testid="inline-diff-morph"
      data-mode={mode}
      className={`relative flex w-[264px] max-w-full flex-col items-center justify-center select-none [--diff-ink:#141414] [--diff-muted:#333333] [--diff-rem-ink:#B91C1C] [--diff-add-ink:#166534] [--diff-rem-bg:rgba(220,38,38,0.10)] [--diff-add-bg:rgba(22,163,74,0.11)] dark:[--diff-ink:#FAFAFA] dark:[--diff-muted:#DCDCDC] dark:[--diff-rem-ink:#FCA5A5] dark:[--diff-add-ink:#86EFAC] dark:[--diff-rem-bg:rgba(248,113,113,0.13)] dark:[--diff-add-bg:rgba(74,222,128,0.13)] ${className}`}
    >
      <div aria-hidden="true" className="pointer-events-none invisible fixed -top-[9999px] left-0 flex flex-nowrap text-[16.5px] leading-[1.32] font-medium tracking-[-0.02em]">
        {tokens.map((tok) =>
          tok.kind === "equal" ? null : (
            <span key={tok.id} ref={(el) => { probeRefs.current[tok.id] = el; }} className="inline-block whitespace-nowrap">{tok.text}</span>
          )
        )}
      </div>

      <button
        type="button"
        disabled={disabled}
        aria-label={`${isDiff ? `Diff view. Revised: ${activeCopy}` : `${MODE_LABEL[mode]} view: ${activeCopy}`}. Click to cycle view.`}
        onClick={(e) => { if (!disabled) { e.stopPropagation(); cycleMode(true); } }}
        className={`m-0 flex min-h-[60px] w-full flex-wrap content-center items-baseline justify-center rounded-[12px] border-0 bg-transparent px-1 py-2 text-center text-[16.5px] leading-[1.82] font-medium tracking-[-0.02em] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/50 motion-reduce:transition-none ${disabled ? "pointer-events-none" : "cursor-pointer motion-safe:active:scale-[0.985]"}`}
      >
        {tokens.map((tok, idx) => {
          const nextVis = tokens.slice(idx + 1).find(isVisible);
          const needsGap = Boolean(nextVis && !nextVis.isPunct);
          const punctAfter = Boolean(nextVis?.isPunct);

          if (tok.kind === "equal") {
            return (
              <span
                key={tok.id}
                className={`inline-block align-baseline ${isAfter ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#333333] dark:text-[#DCDCDC]"}`}
                style={{ marginRight: needsGap ? "0.26em" : "0px", transition: reducedMotion ? "none" : `color 240ms ease, margin ${tBase}` }}
              >
                {tok.text}
              </span>
            );
          }

          const isRemove = tok.kind === "remove";
          const visible = isVisible(tok);
          const measuredW = tokenWidths[tok.id];

          return (
            <span
              key={tok.id}
              aria-hidden={!visible || undefined}
              data-diff-kind={tok.kind}
              data-visible={visible ? "true" : "false"}
              className="relative inline-flex items-baseline justify-center overflow-hidden rounded-[5px] align-baseline leading-[1.32] whitespace-nowrap"
              style={{
                width: measuredW !== undefined ? `${visible ? measuredW + (isDiff ? 8 : 0) : 0}px` : visible ? "auto" : "0px",
                padding: visible && isDiff ? "1px 4px" : "0px",
                marginRight: visible ? (needsGap ? (isDiff ? "0.24em" : "0.26em") : isDiff && punctAfter ? "0.08em" : "0px") : "0px",
                opacity: visible ? 1 : 0,
                transform: visible ? "scale(1) translate(0, 0)" : "scale(0.88) translate(0, 1px)",
                color: isRemove ? (isDiff ? "var(--diff-rem-ink)" : "var(--diff-muted)") : (isDiff ? "var(--diff-add-ink)" : "var(--diff-ink)"),
                backgroundColor: isDiff ? (isRemove ? "var(--diff-rem-bg)" : "var(--diff-add-bg)") : "rgba(0, 0, 0, 0)",
                transition: reducedMotion ? "none" : `width ${tBase}, padding ${tBase}, margin ${tBase}, opacity ${visible ? `260ms ${EASE}` : `190ms ${EASE}`}, transform ${tBase}, color 240ms ease, background-color 260ms ease`,
              }}
            >
              <span className="relative inline-block">
                {tok.text}
                {isRemove && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[53%] right-0 left-0 h-[1.35px] origin-left rounded-full bg-[#DC2626] dark:bg-[#F87171]"
                    style={{
                      transform: `scaleX(${isDiff ? 1 : 0})`,
                      opacity: isDiff ? 0.9 : 0,
                      transition: reducedMotion ? "none" : `transform 280ms ${EASE}, opacity 200ms ease`,
                    }}
                  />
                )}
              </span>
            </span>
          );
        })}
      </button>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
