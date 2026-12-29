"use client";

import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

export interface InlineRenameHandle {
  setPreviewHover: (active: boolean) => void;
  startPreviewEdit: (selected?: boolean) => void;
  setPreviewDraft: (text: string, selected?: boolean) => void;
  triggerEmptyError: () => void;
  commitPreview: () => void;
  reset: () => void;
}

export interface InlineRenameProps {
  value?: string;
  defaultValue?: string;
  onSave?: (next: string) => void;
  trigger?: "click" | "doubleClick";
  maxLength?: number;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<InlineRenameHandle>;
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const normalizeTitle = (raw: string) => raw.trim().replace(/\s+/g, " ");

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

  const domRef = useRef({
    box: null as HTMLSpanElement | null,
    input: null as HTMLInputElement | null,
    display: null as HTMLButtonElement | null,
  });
  const stateRef = useRef({
    editDone: false, value, draft, onSave, reduced: false, disabled,
    saveTimer: null as number | null,
    focusRaf: 0,
  });

  useEffect(() => {
    Object.assign(stateRef.current, { value, draft, onSave, disabled });
    if (disabled) {
      setEditing(false); setPreviewEditing(false); setPreviewSelected(false);
      setPreviewHover(false); setHovered(false); setErrorMsg("");
    }
  }, [value, draft, onSave, disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { stateRef.current.reduced = mq.matches; };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    return () => {
      if (s.saveTimer !== null) window.clearTimeout(s.saveTimer);
      if (s.focusRaf) cancelAnimationFrame(s.focusRaf);
    };
  }, []);

  useEffect(() => {
    if (!editing || !domRef.current.input) return;
    domRef.current.input.focus();
    domRef.current.input.select();
  }, [editing]);

  const animateBox = useCallback((frames: Keyframe[], duration: number) => {
    const box = domRef.current.box;
    if (!stateRef.current.reduced && box && typeof box.animate === "function") {
      box.animate(frames, { duration, easing: EASE });
    }
  }, []);

  const pulseShake = useCallback(() => {
    animateBox(
      [0, -5, 4, -2.5, 1, 0].map((x) => ({ transform: `translate(${x}px, 0px)` })),
      270
    );
  }, [animateBox]);

  const flashSaved = useCallback(() => {
    setSavedVisible(true);
    setSaveTick((n) => n + 1);
    if (stateRef.current.saveTimer !== null) window.clearTimeout(stateRef.current.saveTimer);
    stateRef.current.saveTimer = window.setTimeout(() => setSavedVisible(false), 1150);
    animateBox([{ transform: "scale(0.985)" }, { transform: "scale(1.01)" }, { transform: "scale(1)" }], 260);
  }, [animateBox]);

  const enterEdit = useCallback(() => {
    if (stateRef.current.disabled) return;
    setPreviewEditing(false); setPreviewSelected(false); setPreviewHover(false); setErrorMsg("");
    stateRef.current.editDone = false;
    setDraft(stateRef.current.value);
    setEditing(true);
  }, []);

  const commitValue = useCallback((raw: string, opts: { fromBlur?: boolean; announce?: boolean } = {}) => {
    const cleaned = normalizeTitle(raw);
    const s = stateRef.current;
    if (!cleaned) {
      if (opts.fromBlur) {
        s.editDone = true;
        setEditing(false); setPreviewEditing(false); setPreviewSelected(false); setErrorMsg(""); setDraft(s.value);
        if (opts.announce) setLiveStatus("Reverted empty title");
        return false;
      }
      setErrorMsg("Name can't be empty");
      pulseShake();
      if (opts.announce) setLiveStatus("Name can't be empty");
      return false;
    }

    s.editDone = true;
    setEditing(false); setPreviewEditing(false); setPreviewSelected(false); setErrorMsg(""); setDraft(cleaned);
    if (cleaned !== s.value) {
      if (!isControlled) setInternalValue(cleaned);
      s.onSave?.(cleaned);
      flashSaved();
      if (opts.announce) setLiveStatus(`Renamed to ${cleaned}`);
    }
    return true;
  }, [flashSaved, isControlled, pulseShake]);

  const cancelEdit = useCallback(() => {
    const s = stateRef.current;
    if (s.editDone) return;
    s.editDone = true;
    setEditing(false); setPreviewEditing(false); setPreviewSelected(false); setErrorMsg(""); setDraft(s.value);
    setLiveStatus("Rename cancelled");
    if (s.focusRaf) cancelAnimationFrame(s.focusRaf);
    s.focusRaf = window.requestAnimationFrame(() => {
      s.focusRaf = 0;
      domRef.current.display?.focus({ preventScroll: true });
    });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      setPreviewHover,
      startPreviewEdit(selected = true) {
        setErrorMsg(""); setSavedVisible(false); setPreviewHover(false);
        setDraft(stateRef.current.value); setPreviewSelected(selected); setPreviewEditing(true);
      },
      setPreviewDraft(text, selected = false) {
        setErrorMsg(""); setPreviewSelected(selected); setDraft(text);
      },
      triggerEmptyError() {
        setPreviewSelected(false); setDraft(""); setErrorMsg("Name can't be empty"); pulseShake();
      },
      commitPreview() { commitValue(stateRef.current.draft, { announce: false }); },
      reset() {
        if (stateRef.current.saveTimer !== null) window.clearTimeout(stateRef.current.saveTimer);
        setEditing(false); setPreviewEditing(false); setPreviewSelected(false);
        setPreviewHover(false); setErrorMsg(""); setSavedVisible(false);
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

  const boxTone = hasError
    ? "bg-[#F2F2F2] text-[#111111] shadow-[inset_0_0_0_1px_rgba(220,38,38,0.45)] dark:bg-[#222222] dark:text-[#FAFAFA] dark:shadow-[inset_0_0_0_1px_rgba(248,113,113,0.48)]"
    : isVisualEdit
      ? "bg-[#F2F2F2] text-[#111111] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.16)] dark:bg-[#222222] dark:text-[#FFFFFF] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
      : hovered || previewHover
        ? "bg-black/[0.05] text-[#111111] dark:bg-white/[0.055] dark:text-[#F5F5F5]"
        : "bg-transparent text-[#171717] dark:text-[#EAEAEA]";

  return (
    <span className={`inline-flex max-w-full flex-col items-center justify-center select-none ${className}`}>
      <style>{`@keyframes ld-rename-check{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes ld-rename-caret{0%,48%{opacity:1}52%,100%{opacity:0}}`}</style>

      <div className="relative inline-flex max-w-full items-center justify-center">
        <span
          ref={(el) => { domRef.current.box = el; }}
          data-testid="inline-rename"
          data-editing={editing ? "true" : "false"}
          data-preview-editing={previewEditing ? "true" : "false"}
          data-error={hasError ? "true" : "false"}
          onPointerEnter={() => { if (!stateRef.current.disabled) setHovered(true); }}
          onPointerLeave={() => setHovered(false)}
          className={`relative inline-grid max-w-full items-center rounded-[10px] px-[11px] py-[5px] text-[18px] leading-[28px] font-medium tracking-[-0.02em] transition-[background-color,box-shadow,color] duration-150 ease-out motion-reduce:transition-none ${boxTone}`}
        >
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 min-w-[2ch] whitespace-pre">{measurerText}</span>

          {editing ? (
            <input
              ref={(el) => { domRef.current.input = el; }}
              type="text"
              size={1}
              maxLength={maxLength}
              aria-label={ariaLabel}
              aria-invalid={hasError || undefined}
              placeholder={placeholder}
              value={draft}
              onChange={(e) => { if (errorMsg) setErrorMsg(""); setDraft(e.target.value); }}
              onBlur={() => { if (!stateRef.current.editDone) commitValue(stateRef.current.draft, { fromBlur: true, announce: true }); }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") { e.preventDefault(); commitValue(stateRef.current.draft, { announce: true }); }
                else if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
              }}
              className="col-start-1 row-start-1 m-0 w-full min-w-0 bg-transparent p-0 text-left font-medium tracking-[-0.02em] text-[#111111] outline-none placeholder:text-[#8A8A8A] selection:bg-black/[0.14] selection:text-[#111111] dark:text-[#FFFFFF] dark:placeholder:text-[#6B6B6B] dark:selection:bg-white/[0.22] dark:selection:text-white"
            />
          ) : (
            <button
              ref={(el) => { domRef.current.display = el; }}
              type="button"
              disabled={disabled}
              aria-label={`${value}. ${trigger === "doubleClick" ? "Double-click" : "Click"} or press Enter to rename.`}
              onClick={trigger === "click" ? enterEdit : undefined}
              onDoubleClick={trigger === "doubleClick" ? enterEdit : undefined}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); enterEdit(); } }}
              className={`col-start-1 row-start-1 m-0 cursor-text bg-transparent p-0 text-left whitespace-pre outline-none ${
                previewEditing
                  ? "inline-flex items-center"
                  : `rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-[8px] focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${disabled ? "pointer-events-none" : ""}`
              }`}
            >
              {previewEditing ? (
                draft.length === 0 ? (
                  <>
                    <span className="mr-[1px] inline-block h-[18px] w-[1.5px] rounded-full bg-[#171717] dark:bg-[#EAEAEA]" style={{ animation: "ld-rename-caret 1s step-end infinite" }} />
                    <span className="text-[#8A8A8A] dark:text-[#6B6B6B]">{placeholder}</span>
                  </>
                ) : (
                  <>
                    <span className={previewSelected ? "rounded-[3px] bg-black/[0.14] text-[#111111] dark:bg-white/[0.22] dark:text-white" : "text-[#111111] dark:text-white"}>{draft}</span>
                    {!previewSelected && <span className="ml-[1px] inline-block h-[18px] w-[1.5px] rounded-full bg-[#171717] dark:bg-[#EAEAEA]" style={{ animation: "ld-rename-caret 1s step-end infinite" }} />}
                  </>
                )
              ) : value}
            </button>
          )}
        </span>

        <span aria-hidden="true" className={`pointer-events-none absolute left-[calc(100%+7px)] inline-flex h-[16px] w-[16px] items-center justify-center text-[#8A8A8A] transition-opacity duration-150 ease-out motion-reduce:transition-none ${showPencil ? "opacity-80" : "opacity-0"}`}>
          <svg viewBox="0 0 24 24" className="h-[13px] w-[13px]" fill="none"><path d="M15.8 5.2l3 3L9.4 17.6 5.6 18.4l.8-3.8L15.8 5.2Z" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>

        <span aria-hidden="true" className={`pointer-events-none absolute left-[calc(100%+7px)] inline-flex h-[16px] w-[16px] items-center justify-center text-[#16A34A] transition-opacity duration-200 ease-out dark:text-[#4ADE80] motion-reduce:transition-none ${savedVisible && !isVisualEdit ? "opacity-100" : "opacity-0"}`}>
          <svg key={saveTick} viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill="none">
            <path d="M5.5 12.6L10 17.1L18.5 7.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} style={{ strokeDashoffset: savedVisible ? 0 : 1, animation: savedVisible ? `ld-rename-check 220ms ${EASE} forwards` : "none" }} />
          </svg>
        </span>

        <span role="alert" className={`pointer-events-none absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2 text-[11.5px] leading-none font-normal tracking-[-0.005em] whitespace-nowrap text-[#DC2626] transition-[opacity,transform] duration-150 ease-out dark:text-[#FCA5A5] motion-reduce:transition-none ${hasError ? "translate-y-0 opacity-100" : "-translate-y-[3px] opacity-0"}`}>
          {errorMsg || "Name can't be empty"}
        </span>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveStatus}</span>
    </span>
  );
}
