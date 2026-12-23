"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

export interface InlineRenameHandle {
  /** Visually preview hovering the bare title without hijacking focus. */
  setPreviewHover: (active: boolean) => void;
  /** Visually enter edit mode during auto-demo without calling DOM `.focus()`. */
  startPreviewEdit: (selected?: boolean) => void;
  /** Update the draft text during auto-demo. */
  setPreviewDraft: (text: string, selected?: boolean) => void;
  /** Trigger the empty-submit coral shake + hint in auto-demo. */
  triggerEmptyError: () => void;
  /** Commit the current draft back to bare text with the quiet save pulse. */
  commitPreview: () => void;
  /** Reset back to the initial `defaultValue` cleanly. */
  reset: () => void;
}

export interface InlineRenameProps {
  /** Controlled saved title. Omit to manage state internally. */
  value?: string;
  /** Initial uncontrolled title (default `"Launch Notes"`). */
  defaultValue?: string;
  /** Called only when a non-empty, changed title is committed. */
  onSave?: (next: string) => void;
  /** Activate edit mode on single click (default) or double click. */
  trigger?: "click" | "doubleClick";
  /** Maximum characters allowed (default `28`). */
  maxLength?: number;
  /** Accessible label for the editable title. */
  ariaLabel?: string;
  /** Placeholder shown inside the empty input. */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<InlineRenameHandle>;
}

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

function normalizeTitle(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function InlineRename({
  value: controlledValue,
  defaultValue = "Launch Notes",
  onSave,
  trigger = "click",
  maxLength = 28,
  ariaLabel = "Title",
  placeholder = "Untitled",
  disabled = false,
  className = "",
  ref,
}: InlineRenameProps) {
  const isControlled = controlledValue !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const value = isControlled ? controlledValue : internalValue;

  const [editing, setEditing] = useState(false);
  const [previewEditing, setPreviewEditing] = useState(false);
  const [previewSelected, setPreviewSelected] = useState(false);
  const [previewHover, setPreviewHover] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [draft, setDraft] = useState(value);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedVisible, setSavedVisible] = useState(false);
  const [saveTick, setSaveTick] = useState(0);
  const [liveStatus, setLiveStatus] = useState("");

  const boxRef = useRef<HTMLSpanElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const displayRef = useRef<HTMLButtonElement | null>(null);
  const editDoneRef = useRef(false);
  const valueRef = useRef(value);
  const draftRef = useRef(draft);
  const onSaveRef = useRef(onSave);
  const reducedRef = useRef(false);
  const disabledRef = useRef(disabled);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      setEditing(false);
      setPreviewEditing(false);
      setPreviewSelected(false);
      setPreviewHover(false);
      setHovered(false);
      setErrorMsg("");
    }
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Auto-focus & select text ONLY when real user editing begins
  useEffect(() => {
    if (!editing) return;
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [editing]);

  const pulseShake = useCallback(() => {
    if (reducedRef.current || !boxRef.current || typeof boxRef.current.animate !== "function") return;
    boxRef.current.animate(
      [
        { transform: "translate(0px, 0px)" },
        { transform: "translate(-5px, 0px)" },
        { transform: "translate(4px, 0px)" },
        { transform: "translate(-2.5px, 0px)" },
        { transform: "translate(1px, 0px)" },
        { transform: "translate(0px, 0px)" },
      ],
      { duration: 270, easing: EASE_OUT }
    );
  }, []);

  const flashSaved = useCallback(() => {
    setSavedVisible(true);
    setSaveTick((n) => n + 1);
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      setSavedVisible(false);
    }, 1150);

    if (!reducedRef.current && boxRef.current && typeof boxRef.current.animate === "function") {
      boxRef.current.animate(
        [
          { transform: "scale(0.985)" },
          { transform: "scale(1.01)" },
          { transform: "scale(1)" },
        ],
        { duration: 260, easing: EASE_OUT }
      );
    }
  }, []);

  const enterEdit = useCallback(() => {
    if (disabledRef.current) return;
    setPreviewEditing(false);
    setPreviewSelected(false);
    setPreviewHover(false);
    setErrorMsg("");
    editDoneRef.current = false;
    setDraft(valueRef.current);
    setEditing(true);
  }, []);

  const commitValue = useCallback(
    (raw: string, opts: { fromBlur?: boolean; announce?: boolean } = {}) => {
      const cleaned = normalizeTitle(raw);
      if (!cleaned) {
        if (opts.fromBlur) {
          // Clicking away on an empty draft safely restores the last valid title
          editDoneRef.current = true;
          setEditing(false);
          setPreviewEditing(false);
          setPreviewSelected(false);
          setErrorMsg("");
          setDraft(valueRef.current);
          if (opts.announce) setLiveStatus("Reverted empty title");
          return false;
        }
        setErrorMsg("Name can't be empty");
        pulseShake();
        if (opts.announce) setLiveStatus("Name can't be empty");
        return false;
      }

      editDoneRef.current = true;
      setEditing(false);
      setPreviewEditing(false);
      setPreviewSelected(false);
      setErrorMsg("");

      const changed = cleaned !== valueRef.current;
      setDraft(cleaned);
      if (changed) {
        if (!isControlled) setInternalValue(cleaned);
        onSaveRef.current?.(cleaned);
        flashSaved();
        if (opts.announce) setLiveStatus(`Renamed to ${cleaned}`);
      }
      return true;
    },
    [flashSaved, isControlled, pulseShake]
  );

  const cancelEdit = useCallback(() => {
    if (editDoneRef.current) return;
    editDoneRef.current = true;
    setEditing(false);
    setPreviewEditing(false);
    setPreviewSelected(false);
    setErrorMsg("");
    setDraft(valueRef.current);
    setLiveStatus("Rename cancelled");
    window.requestAnimationFrame(() => displayRef.current?.focus({ preventScroll: true }));
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      setPreviewHover(active: boolean) {
        setPreviewHover(active);
      },
      startPreviewEdit(selected = true) {
        setErrorMsg("");
        setSavedVisible(false);
        setPreviewHover(false);
        setDraft(valueRef.current);
        setPreviewSelected(selected);
        setPreviewEditing(true);
      },
      setPreviewDraft(text: string, selected = false) {
        setErrorMsg("");
        setPreviewSelected(selected);
        setDraft(text);
      },
      triggerEmptyError() {
        setPreviewSelected(false);
        setDraft("");
        setErrorMsg("Name can't be empty");
        pulseShake();
      },
      commitPreview() {
        commitValue(draftRef.current, { announce: false });
      },
      reset() {
        if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
        setEditing(false);
        setPreviewEditing(false);
        setPreviewSelected(false);
        setPreviewHover(false);
        setErrorMsg("");
        setSavedVisible(false);
        if (!isControlled) setInternalValue(defaultValue);
        setDraft(defaultValue);
      },
    }),
    [commitValue, defaultValue, isControlled, pulseShake]
  );

  const isVisualEdit = editing || previewEditing;
  const hasError = errorMsg.length > 0;
  const showPencil = (hovered || previewHover) && !isVisualEdit && !savedVisible;
  const measurerText = isVisualEdit ? (draft.length > 0 ? draft : placeholder) : value;

  return (
    <span className={`inline-flex max-w-full flex-col items-center justify-center select-none ${className}`}>
      <style>{`
        @keyframes ld-rename-check {
          from { stroke-dashoffset: 1; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes ld-rename-caret {
          0%, 48% { opacity: 1; }
          52%, 100% { opacity: 0; }
        }
      `}</style>

      <div className="relative inline-flex max-w-full items-center justify-center">
        <span
          ref={boxRef}
          data-testid="inline-rename"
          data-editing={editing ? "true" : "false"}
          data-preview-editing={previewEditing ? "true" : "false"}
          data-error={hasError ? "true" : "false"}
          onPointerEnter={() => {
            if (!disabledRef.current) setHovered(true);
          }}
          onPointerLeave={() => setHovered(false)}
          className={`relative inline-grid max-w-full items-center rounded-[10px] px-[11px] py-[5px] text-[18px] leading-[28px] font-medium tracking-[-0.02em] transition-[background-color,box-shadow,color] duration-150 ease-out motion-reduce:transition-none ${
            hasError
              ? "bg-[#F2F2F2] text-[#111111] shadow-[inset_0_0_0_1px_rgba(220,38,38,0.45)] dark:bg-[#222222] dark:text-[#FAFAFA] dark:shadow-[inset_0_0_0_1px_rgba(248,113,113,0.48)]"
              : isVisualEdit
                ? "bg-[#F2F2F2] text-[#111111] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.16)] dark:bg-[#222222] dark:text-[#FFFFFF] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
                : hovered || previewHover
                  ? "bg-black/[0.05] text-[#111111] dark:bg-white/[0.055] dark:text-[#F5F5F5]"
                  : "bg-transparent text-[#171717] dark:text-[#EAEAEA]"
          }`}
        >
          {/* Exact-metric hidden span locks identical baseline, padding, and width for a 0px edit swap */}
          <span
            aria-hidden="true"
            className="invisible col-start-1 row-start-1 min-w-[2ch] whitespace-pre"
          >
            {measurerText}
          </span>

          {editing ? (
            <input
              ref={inputRef}
              type="text"
              size={1}
              maxLength={maxLength}
              aria-label={ariaLabel}
              aria-invalid={hasError || undefined}
              placeholder={placeholder}
              value={draft}
              onChange={(e) => {
                if (errorMsg) setErrorMsg("");
                setDraft(e.target.value);
              }}
              onBlur={() => {
                if (!editDoneRef.current) {
                  commitValue(draftRef.current, { fromBlur: true, announce: true });
                }
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitValue(draftRef.current, { announce: true });
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  cancelEdit();
                }
              }}
              className="col-start-1 row-start-1 m-0 w-full min-w-0 bg-transparent p-0 text-left font-medium tracking-[-0.02em] text-[#111111] outline-none placeholder:text-[#8A8A8A] selection:bg-black/[0.14] selection:text-[#111111] dark:text-[#FFFFFF] dark:placeholder:text-[#6B6B6B] dark:selection:bg-white/[0.22] dark:selection:text-white"
            />
          ) : previewEditing ? (
            <button
              ref={displayRef}
              type="button"
              disabled={disabled}
              aria-label={`${value}. ${trigger === "doubleClick" ? "Double-click" : "Click"} or press Enter to rename.`}
              onClick={trigger === "click" ? enterEdit : undefined}
              onDoubleClick={trigger === "doubleClick" ? enterEdit : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  enterEdit();
                }
              }}
              className="col-start-1 row-start-1 m-0 inline-flex cursor-text items-center bg-transparent p-0 text-left whitespace-pre outline-none"
            >
              {draft.length === 0 ? (
                <>
                  <span
                    className="mr-[1px] inline-block h-[18px] w-[1.5px] rounded-full bg-[#171717] dark:bg-[#EAEAEA]"
                    style={{ animation: "ld-rename-caret 1s step-end infinite" }}
                  />
                  <span className="text-[#8A8A8A] dark:text-[#6B6B6B]">{placeholder}</span>
                </>
              ) : (
                <>
                  <span
                    className={
                      previewSelected
                        ? "rounded-[3px] bg-black/[0.14] text-[#111111] dark:bg-white/[0.22] dark:text-white"
                        : "text-[#111111] dark:text-white"
                    }
                  >
                    {draft}
                  </span>
                  {!previewSelected ? (
                    <span
                      className="ml-[1px] inline-block h-[18px] w-[1.5px] rounded-full bg-[#171717] dark:bg-[#EAEAEA]"
                      style={{ animation: "ld-rename-caret 1s step-end infinite" }}
                    />
                  ) : null}
                </>
              )}
            </button>
          ) : (
            <button
              ref={displayRef}
              type="button"
              disabled={disabled}
              aria-label={`${value}. ${trigger === "doubleClick" ? "Double-click" : "Click"} or press Enter to rename.`}
              onClick={trigger === "click" ? enterEdit : undefined}
              onDoubleClick={trigger === "doubleClick" ? enterEdit : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  enterEdit();
                }
              }}
              className={`col-start-1 row-start-1 m-0 cursor-text rounded-[6px] bg-transparent p-0 text-left whitespace-pre outline-none focus-visible:outline-2 focus-visible:outline-offset-[8px] focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                disabled ? "pointer-events-none" : ""
              }`}
            >
              {value}
            </button>
          )}
        </span>

        {/* Floating trailing cue (pencil on hover, crisp emerald check after save) — 0px reflow */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-[calc(100%+7px)] inline-flex h-[16px] w-[16px] items-center justify-center text-[#8A8A8A] transition-opacity duration-150 ease-out motion-reduce:transition-none ${
            showPencil ? "opacity-80" : "opacity-0"
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-[13px] w-[13px]" fill="none">
            <path
              d="M15.8 5.2l3 3L9.4 17.6 5.6 18.4l.8-3.8L15.8 5.2Z"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>

        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-[calc(100%+7px)] inline-flex h-[16px] w-[16px] items-center justify-center text-[#16A34A] transition-opacity duration-200 ease-out dark:text-[#4ADE80] motion-reduce:transition-none ${
            savedVisible && !isVisualEdit ? "opacity-100" : "opacity-0"
          }`}
        >
          <svg key={saveTick} viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill="none">
            <path
              d="M5.5 12.6L10 17.1L18.5 7.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray={1}
              style={{
                strokeDashoffset: savedVisible ? 0 : 1,
                animation: savedVisible ? `ld-rename-check 220ms ${EASE_OUT} forwards` : "none",
              }}
            />
          </svg>
        </span>

        {/* Inline empty-error message fades cleanly beneath without shifting layout */}
        <span
          role="alert"
          className={`pointer-events-none absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2 text-[11.5px] leading-none font-normal tracking-[-0.005em] whitespace-nowrap text-[#DC2626] transition-[opacity,transform] duration-150 ease-out dark:text-[#FCA5A5] motion-reduce:transition-none ${
            hasError ? "translate-y-0 opacity-100" : "-translate-y-[3px] opacity-0"
          }`}
        >
          {errorMsg || "Name can't be empty"}
        </span>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </span>
  );
}
