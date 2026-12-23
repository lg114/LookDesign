"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type DiffViewMode = "before" | "diff" | "after";

export interface InlineDiffMorphHandle {
  setMode: (mode: DiffViewMode) => void;
  nextMode: () => void;
  reset: () => void;
}

export interface InlineDiffMorphProps {
  /** Original text before revision. */
  before?: string;
  /** Revised text after editing. */
  after?: string;
  /** Controlled view mode (`"before"` | `"diff"` | `"after"`). */
  mode?: DiffViewMode;
  /** Initial uncontrolled view mode (default `"diff"`). */
  defaultMode?: DiffViewMode;
  onModeChange?: (mode: DiffViewMode) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<InlineDiffMorphHandle>;
}

type DiffKind = "equal" | "remove" | "add";

interface DiffToken {
  id: string;
  text: string;
  kind: DiffKind;
  /** True when this token is punctuation (attaches tightly to the preceding token). */
  isPunct: boolean;
}

const DEFAULT_BEFORE = "Write copy that feels really clear and calm.";
const DEFAULT_AFTER = "Write copy that feels clear and effortless.";
const MODE_CYCLE: readonly DiffViewMode[] = ["before", "diff", "after"];
const MODE_ANNOUNCEMENT: Record<DiffViewMode, string> = {
  before: "original",
  diff: "diff",
  after: "revised",
};
const TOKEN_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const PUNCT_RE = /^[.,!?;:)\]}"']+$/;

function tokenizeWords(input: string): string[] {
  return input.match(/[.,!?;:()\[\]"'—–-]+|[^\s.,!?;:()\[\]"'—–-]+/g) ?? [];
}

/** Word-level LCS diff with punctuation-aware tokens so unchanged words stay anchored. */
function diffWords(beforeText: string, afterText: string): DiffToken[] {
  const a = tokenizeWords(beforeText);
  const b = tokenizeWords(afterText);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: { text: string; kind: DiffKind }[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ text: a[i], kind: "equal" });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ text: a[i], kind: "remove" });
      i += 1;
    } else {
      raw.push({ text: b[j], kind: "add" });
      j += 1;
    }
  }
  while (i < m) raw.push({ text: a[i++], kind: "remove" });
  while (j < n) raw.push({ text: b[j++], kind: "add" });

  return raw.map((tok, idx) => ({
    id: `${idx}-${tok.kind}-${tok.text}`,
    text: tok.text,
    kind: tok.kind,
    isPunct: PUNCT_RE.test(tok.text),
  }));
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
  const measureRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const modeRef = useRef<DiffViewMode>(mode);
  const onModeChangeRef = useRef(onModeChange);

  useEffect(() => {
    modeRef.current = mode;
    onModeChangeRef.current = onModeChange;
  }, [mode, onModeChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Measure exact intrinsic pixel width of each removable/added token for crisp width morphing
  const measureTokens = useCallback(() => {
    const next: Record<string, number> = {};
    let changed = false;
    for (const tok of tokens) {
      if (tok.kind === "equal") continue;
      const el = measureRefs.current[tok.id];
      if (!el) continue;
      const measured = Math.ceil(el.getBoundingClientRect().width * 10) / 10;
      if (measured <= 0) return;
      next[tok.id] = measured;
    }
    setTokenWidths((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length !== nextKeys.length) {
        changed = true;
      } else {
        for (const k of nextKeys) {
          if (Math.abs((prev[k] ?? -1) - next[k]) > 0.25) {
            changed = true;
            break;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [tokens]);

  useLayoutEffect(() => {
    measureTokens();
  }, [measureTokens]);

  useEffect(() => {
    let alive = true;
    const rootEl = rootRef.current;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!alive) return;
            measureTokens();
          })
        : null;
    if (ro && rootEl) ro.observe(rootEl);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (alive) measureTokens();
      });
    }
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [measureTokens]);

  const selectMode = useCallback(
    (next: DiffViewMode, announce = false) => {
      modeRef.current = next;
      if (controlledMode === undefined) setInternalMode(next);
      onModeChangeRef.current?.(next);
      if (announce) setLiveStatus(`Showing ${MODE_ANNOUNCEMENT[next]} text`);
    },
    [controlledMode]
  );

  const cycleMode = useCallback(
    (announce = false) => {
      const idx = MODE_CYCLE.indexOf(modeRef.current);
      selectMode(MODE_CYCLE[(idx + 1) % MODE_CYCLE.length], announce);
    },
    [selectMode]
  );

  useImperativeHandle(
    ref,
    () => ({
      setMode: (next: DiffViewMode) => selectMode(next, false),
      nextMode: () => cycleMode(false),
      reset: () => selectMode(defaultMode, false),
    }),
    [cycleMode, defaultMode, selectMode]
  );

  const isDiff = mode === "diff";
  const isBefore = mode === "before";
  const isAfter = mode === "after";
  const transitionBase = reducedMotion ? "none" : `320ms ${TOKEN_EASE}`;
  const isTokenVisible = (tok: DiffToken) =>
    tok.kind === "equal" ? true : tok.kind === "remove" ? !isAfter : !isBefore;
  const activeCopy = isBefore ? before : after;

  return (
    <div
      ref={rootRef}
      data-testid="inline-diff-morph"
      data-mode={mode}
      className={`relative flex w-[264px] max-w-full flex-col items-center justify-center select-none [--diff-ink:#141414] [--diff-muted:#333333] [--diff-rem-ink:#B91C1C] [--diff-add-ink:#166534] [--diff-rem-bg:rgba(220,38,38,0.10)] [--diff-add-bg:rgba(22,163,74,0.11)] dark:[--diff-ink:#FAFAFA] dark:[--diff-muted:#DCDCDC] dark:[--diff-rem-ink:#FCA5A5] dark:[--diff-add-ink:#86EFAC] dark:[--diff-rem-bg:rgba(248,113,113,0.13)] dark:[--diff-add-bg:rgba(74,222,128,0.13)] ${className}`}
    >
      {/* Hidden intrinsic width measurement probes */}
      <div
        aria-hidden="true"
        className="pointer-events-none invisible fixed -top-[9999px] left-0 flex flex-nowrap text-[16.5px] leading-[1.32] font-medium tracking-[-0.02em]"
      >
        {tokens.map((tok) =>
          tok.kind === "equal" ? null : (
            <span
              key={tok.id}
              ref={(el) => {
                measureRefs.current[tok.id] = el;
              }}
              className="inline-block whitespace-nowrap"
            >
              {tok.text}
            </span>
          )
        )}
      </div>

      {/* Clickable inline morphing sentence */}
      <button
        type="button"
        disabled={disabled}
        aria-label={`${isDiff ? `Diff view. Revised: ${activeCopy}` : `${MODE_ANNOUNCEMENT[mode]} view: ${activeCopy}`}. Click to cycle view.`}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          cycleMode(true);
        }}
        className={`m-0 flex min-h-[60px] w-full flex-wrap content-center items-baseline justify-center rounded-[12px] border-0 bg-transparent px-1 py-2 text-center text-[16.5px] leading-[1.82] font-medium tracking-[-0.02em] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/50 motion-reduce:transition-none ${
          disabled ? "pointer-events-none" : "cursor-pointer motion-safe:active:scale-[0.985]"
        }`}
      >
        {tokens.map((tok, idx) => {
          let nextVisibleTok: DiffToken | undefined;
          for (let j = idx + 1; j < tokens.length; j++) {
            if (isTokenVisible(tokens[j])) {
              nextVisibleTok = tokens[j];
              break;
            }
          }
          const needsGapAfter = Boolean(nextVisibleTok && !nextVisibleTok.isPunct);
          const punctAfterPill = Boolean(nextVisibleTok && nextVisibleTok.isPunct);

          if (tok.kind === "equal") {
            return (
              <span
                key={tok.id}
                className={`inline-block align-baseline ${isAfter ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#333333] dark:text-[#DCDCDC]"}`}
                style={{
                  marginRight: needsGapAfter ? "0.26em" : "0px",
                  transition: reducedMotion ? "none" : `color 240ms ease, margin ${transitionBase}`,
                }}
              >
                {tok.text}
              </span>
            );
          }

          const isRemove = tok.kind === "remove";
          const visible = isTokenVisible(tok);
          const highlighted = isDiff;
          const measuredW = tokenWidths[tok.id];

          const widthStyle =
            measuredW !== undefined
              ? `${visible ? measuredW + (highlighted ? 8 : 0) : 0}px`
              : visible
                ? "auto"
                : "0px";

          const color = isRemove
            ? highlighted
              ? "var(--diff-rem-ink)"
              : "var(--diff-muted)"
            : highlighted
              ? "var(--diff-add-ink)"
              : "var(--diff-ink)";

          const bgColor = highlighted
            ? isRemove
              ? "var(--diff-rem-bg)"
              : "var(--diff-add-bg)"
            : "rgba(0, 0, 0, 0)";

          return (
            <span
              key={tok.id}
              aria-hidden={!visible || undefined}
              data-diff-kind={tok.kind}
              data-visible={visible ? "true" : "false"}
              className="relative inline-flex items-baseline justify-center overflow-hidden rounded-[5px] align-baseline leading-[1.32] whitespace-nowrap"
              style={{
                width: widthStyle,
                paddingTop: visible && highlighted ? "1px" : "0px",
                paddingBottom: visible && highlighted ? "1px" : "0px",
                paddingLeft: visible && highlighted ? "4px" : "0px",
                paddingRight: visible && highlighted ? "4px" : "0px",
                marginRight: visible
                  ? needsGapAfter
                    ? highlighted
                      ? "0.24em"
                      : "0.26em"
                    : highlighted && punctAfterPill
                      ? "0.08em"
                      : "0px"
                  : "0px",
                opacity: visible ? 1 : 0,
                transform: visible ? "scale(1) translate(0, 0)" : "scale(0.88) translate(0, 1px)",
                color,
                backgroundColor: bgColor,
                transition: reducedMotion
                  ? "none"
                  : `width ${transitionBase}, padding ${transitionBase}, margin ${transitionBase}, opacity ${
                      visible ? `260ms ${TOKEN_EASE}` : `190ms ${TOKEN_EASE}`
                    }, transform ${transitionBase}, color 240ms ease, background-color 260ms ease`,
              }}
            >
              <span className="relative inline-block">
                {tok.text}
                {isRemove ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[53%] right-0 left-0 h-[1.35px] origin-left rounded-full bg-[#DC2626] dark:bg-[#F87171]"
                    style={{
                      transform: `scaleX(${highlighted ? 1 : 0})`,
                      opacity: highlighted ? 0.9 : 0,
                      transition: reducedMotion
                        ? "none"
                        : `transform 280ms ${TOKEN_EASE}, opacity 200ms ease`,
                    }}
                  />
                ) : null}
              </span>
            </span>
          );
        })}
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
