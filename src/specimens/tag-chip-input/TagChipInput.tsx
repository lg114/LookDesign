"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface TagChipInputHandle {
  /** Programmatically set the in-progress draft text (for preview demos). */
  setDraft: (text: string) => void;
  /** Commit a tag with full enter animation (ignores duplicates cleanly). */
  addTag: (tag: string) => void;
  /** First step of two-step Backspace: highlight the trailing tag before deletion. */
  armLast: () => void;
  /** Disarm any highlighted tag. */
  disarm: () => void;
  /** Remove the trailing tag with FLIP reflow and fade-out ghost. */
  removeLast: () => void;
  /** Reset back to initial `defaultValue` tags and clear draft. */
  reset: () => void;
}

export interface TagChipInputProps {
  /** Controlled tag list. Omit to manage state internally. */
  value?: readonly string[];
  /** Initial uncontrolled tags (default `["Design", "Motion"]`). */
  defaultValue?: readonly string[];
  onChange?: (tags: string[]) => void;
  /** Maximum number of tags allowed (default `6`). */
  maxTags?: number;
  /** Placeholder when at least one tag is present (default `""`). */
  placeholder?: string;
  /** Placeholder when no tags are present (default `"Add tag…"`). */
  emptyPlaceholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<TagChipInputHandle>;
}

interface TagItem {
  id: string;
  label: string;
}

interface ExitingChip {
  id: string;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
  armed: boolean;
}

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_POP = "cubic-bezier(0.34, 1.32, 0.64, 1)";

function normalizeTag(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function toTagItems(labels: readonly string[], nextSeq: () => number): TagItem[] {
  const seen = new Set<string>();
  const out: TagItem[] = [];
  for (const raw of labels) {
    const label = normalizeTag(raw);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push({ id: `tag-${nextSeq()}`, label });
  }
  return out;
}

export function TagChipInput({
  value: controlledValue,
  defaultValue = ["Design", "Motion"],
  onChange,
  maxTags = 6,
  placeholder = "",
  emptyPlaceholder = "Add tag…",
  ariaLabel = "Tags",
  disabled = false,
  className = "",
  ref,
}: TagChipInputProps) {
  const seqRef = useRef(0);
  const nextId = useCallback(() => ++seqRef.current, []);

  const [internalItems, setInternalItems] = useState<TagItem[]>(() =>
    toTagItems(defaultValue, () => ++seqRef.current)
  );
  const isControlled = controlledValue !== undefined;

  // Keep stable IDs per label when running controlled
  const controlledItemsRef = useRef<TagItem[]>([]);
  const items = isControlled
    ? (() => {
        const prevByKey = new Map(controlledItemsRef.current.map((t) => [t.label.toLowerCase(), t]));
        const seen = new Set<string>();
        const synced: TagItem[] = [];
        for (const raw of controlledValue) {
          const label = normalizeTag(raw);
          const key = label.toLowerCase();
          if (!label || seen.has(key)) continue;
          seen.add(key);
          const existing = prevByKey.get(key);
          synced.push(existing ? { ...existing, label } : { id: `tag-${++seqRef.current}`, label });
        }
        controlledItemsRef.current = synced;
        return synced;
      })()
    : internalItems;

  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [dupId, setDupId] = useState<string | null>(null);
  const [exiting, setExiting] = useState<ExitingChip[]>([]);
  const [innerHeight, setInnerHeight] = useState<number | undefined>(undefined);
  const [liveStatus, setLiveStatus] = useState("");

  const fieldRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const chipNodesRef = useRef(new Map<string, HTMLElement>());
  const prevRectsRef = useRef(new Map<string, DOMRect>());
  const prevInputRectRef = useRef<DOMRect | null>(null);
  const enteringIdsRef = useRef(new Set<string>());
  const itemsRef = useRef(items);
  const armedIdRef = useRef(armedId);
  const disabledRef = useRef(disabled);
  const reducedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const dupTimerRef = useRef<number | null>(null);
  const exitTimersRef = useRef<number[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    armedIdRef.current = armedId;
  }, [armedId]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      setFocused(false);
      setArmedId(null);
      setDupId(null);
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
    const exitTimers = exitTimersRef.current;
    return () => {
      if (dupTimerRef.current !== null) window.clearTimeout(dupTimerRef.current);
      for (const id of exitTimers) window.clearTimeout(id);
    };
  }, []);

  // Measure natural wrapped height so 1-row <-> 2-row transitions glide vertically
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const sync = () => {
      const nextH = Math.ceil(el.getBoundingClientRect().height);
      if (nextH > 0) setInnerHeight((prev) => (prev === nextH ? prev : nextH));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const capturePositions = useCallback(() => {
    const field = fieldRef.current;
    if (!field) return;
    const fr = field.getBoundingClientRect();
    const map = new Map<string, DOMRect>();
    chipNodesRef.current.forEach((node, id) => {
      const r = node.getBoundingClientRect();
      map.set(id, new DOMRect(r.left - fr.left, r.top - fr.top, r.width, r.height));
    });
    prevRectsRef.current = map;
    if (inputRef.current) {
      const ir = inputRef.current.getBoundingClientRect();
      prevInputRectRef.current = new DOMRect(ir.left - fr.left, ir.top - fr.top, ir.width, ir.height);
    }
  }, []);

  const pulseContainer = useCallback(() => {
    if (reducedRef.current || !fieldRef.current || typeof fieldRef.current.animate !== "function") return;
    fieldRef.current.animate(
      [
        { transform: "translate(0px, 0px)" },
        { transform: "translate(-5px, 0px)" },
        { transform: "translate(4px, 0px)" },
        { transform: "translate(-2px, 0px)" },
        { transform: "translate(0px, 0px)" },
      ],
      { duration: 240, easing: EASE_OUT }
    );
  }, []);

  const pulseDuplicate = useCallback((id: string, label: string) => {
    setDupId(id);
    setLiveStatus(`${label} already added`);
    if (dupTimerRef.current !== null) window.clearTimeout(dupTimerRef.current);
    dupTimerRef.current = window.setTimeout(() => {
      setDupId((prev) => (prev === id ? null : prev));
    }, 520);

    if (!reducedRef.current) {
      const node = chipNodesRef.current.get(id);
      if (node && typeof node.animate === "function") {
        node.animate(
          [
            { transform: "translate(0px, 0px) scale(1)" },
            { transform: "translate(-3px, 0px) scale(1.04)" },
            { transform: "translate(3px, 0px) scale(1.02)" },
            { transform: "translate(0px, 0px) scale(1)" },
          ],
          { duration: 240, easing: EASE_OUT }
        );
      }
    }
  }, []);

  const addOneTag = useCallback(
    (raw: string, options?: { announce?: boolean; clearDraft?: boolean }) => {
      const label = normalizeTag(raw);
      if (!label) return false;
      const current = itemsRef.current;
      const existing = current.find((t) => t.label.toLowerCase() === label.toLowerCase());
      if (existing) {
        pulseDuplicate(existing.id, existing.label);
        if (options?.clearDraft) setDraft("");
        return false;
      }
      if (current.length >= maxTags) {
        pulseContainer();
        setLiveStatus(`Maximum ${maxTags} tags`);
        return false;
      }

      capturePositions();
      const newItem: TagItem = { id: `tag-${nextId()}`, label };
      enteringIdsRef.current.add(newItem.id);
      const nextList = [...current, newItem];
      setArmedId(null);
      if (options?.clearDraft) setDraft("");

      if (!isControlled) setInternalItems(nextList);
      onChangeRef.current?.(nextList.map((t) => t.label));
      if (options?.announce !== false) setLiveStatus(`Added ${label}`);
      return true;
    },
    [capturePositions, isControlled, maxTags, nextId, pulseContainer, pulseDuplicate]
  );

  const addManyTags = useCallback(
    (rawList: string[]) => {
      const current = itemsRef.current;
      const seen = new Set(current.map((t) => t.label.toLowerCase()));
      const additions: TagItem[] = [];
      for (const raw of rawList) {
        const label = normalizeTag(raw);
        const key = label.toLowerCase();
        if (!label || seen.has(key)) continue;
        if (current.length + additions.length >= maxTags) break;
        seen.add(key);
        const item: TagItem = { id: `tag-${nextId()}`, label };
        enteringIdsRef.current.add(item.id);
        additions.push(item);
      }
      if (additions.length === 0) return;

      capturePositions();
      const nextList = [...current, ...additions];
      setArmedId(null);
      setDraft("");
      if (!isControlled) setInternalItems(nextList);
      onChangeRef.current?.(nextList.map((t) => t.label));
      setLiveStatus(`Added ${additions.map((t) => t.label).join(", ")}`);
    },
    [capturePositions, isControlled, maxTags, nextId]
  );

  const removeTagById = useCallback(
    (id: string, options?: { announce?: boolean }) => {
      const current = itemsRef.current;
      const target = current.find((t) => t.id === id);
      if (!target) return;

      const field = fieldRef.current;
      const node = chipNodesRef.current.get(id);
      if (field && node && !reducedRef.current) {
        const fr = field.getBoundingClientRect();
        const r = node.getBoundingClientRect();
        const ghost: ExitingChip = {
          id: `${id}-exit-${nextId()}`,
          label: target.label,
          left: r.left - fr.left,
          top: r.top - fr.top,
          width: r.width,
          height: r.height,
          armed: armedIdRef.current === id,
        };
        setExiting((prev) => [...prev, ghost]);
        const tid = window.setTimeout(() => {
          setExiting((prev) => prev.filter((g) => g.id !== ghost.id));
        }, 220);
        exitTimersRef.current.push(tid);
      }

      capturePositions();
      const nextList = current.filter((t) => t.id !== id);
      setArmedId((prev) => (prev === id ? null : prev));
      if (!isControlled) setInternalItems(nextList);
      onChangeRef.current?.(nextList.map((t) => t.label));
      if (options?.announce !== false) setLiveStatus(`Removed ${target.label}`);
    },
    [capturePositions, isControlled, nextId]
  );

  // FLIP animation on surviving chips + input, and spring pop-in on newly inserted chips
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field || reducedRef.current) {
      enteringIdsRef.current.clear();
      prevRectsRef.current.clear();
      prevInputRectRef.current = null;
      return;
    }

    const fr = field.getBoundingClientRect();

    chipNodesRef.current.forEach((node, id) => {
      if (typeof node.animate !== "function") return;

      if (enteringIdsRef.current.has(id)) {
        enteringIdsRef.current.delete(id);
        node.animate(
          [
            { opacity: 0, transform: "translate(-5px, 0px) scale(0.84)" },
            { opacity: 1, transform: "translate(0px, 0px) scale(1)" },
          ],
          { duration: 280, easing: EASE_POP }
        );
        return;
      }

      const prev = prevRectsRef.current.get(id);
      if (!prev) return;
      const curr = node.getBoundingClientRect();
      const dx = prev.left - (curr.left - fr.left);
      const dy = prev.top - (curr.top - fr.top);
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        node.animate(
          [
            { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` },
            { transform: "translate(0px, 0px)" },
          ],
          { duration: 250, easing: EASE_OUT }
        );
      }
    });

    if (inputRef.current && prevInputRectRef.current && typeof inputRef.current.animate === "function") {
      const curr = inputRef.current.getBoundingClientRect();
      const dx = prevInputRectRef.current.left - (curr.left - fr.left);
      const dy = prevInputRectRef.current.top - (curr.top - fr.top);
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        inputRef.current.animate(
          [
            { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` },
            { transform: "translate(0px, 0px)" },
          ],
          { duration: 240, easing: EASE_OUT }
        );
      }
    }

    enteringIdsRef.current.clear();
    prevRectsRef.current.clear();
    prevInputRectRef.current = null;
  }, [items]);

  // Subtle tactile pop when a chip enters the armed Backspace confirmation state
  useEffect(() => {
    if (!armedId || reducedRef.current) return;
    const node = chipNodesRef.current.get(armedId);
    if (node && typeof node.animate === "function") {
      node.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.045)" },
          { transform: "scale(1)" },
        ],
        { duration: 190, easing: EASE_OUT }
      );
    }
  }, [armedId]);

  useImperativeHandle(
    ref,
    () => ({
      setDraft(text: string) {
        setArmedId(null);
        setDraft(text);
      },
      addTag(tag: string) {
        addOneTag(tag, { announce: false, clearDraft: true });
      },
      armLast() {
        const list = itemsRef.current;
        const last = list[list.length - 1];
        if (!last) return;
        setArmedId(last.id);
      },
      disarm() {
        setArmedId(null);
      },
      removeLast() {
        const list = itemsRef.current;
        const last = list[list.length - 1];
        if (!last) return;
        removeTagById(last.id, { announce: false });
      },
      reset() {
        setArmedId(null);
        setDupId(null);
        setDraft("");
        setExiting([]);
        if (!isControlled) {
          capturePositions();
          setInternalItems(toTagItems(defaultValue, nextId));
        }
      },
    }),
    [addOneTag, capturePositions, defaultValue, isControlled, nextId, removeTagById]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabledRef.current) return;
    const trimmed = draft.trim();

    if (e.key === "Enter" || e.key === ",") {
      if (trimmed) {
        e.preventDefault();
        addOneTag(trimmed, { clearDraft: true });
      } else if (e.key === ",") {
        e.preventDefault();
      }
      return;
    }

    if (e.key === "Backspace" && draft.length === 0) {
      const list = itemsRef.current;
      const last = list[list.length - 1];
      if (!last) return;
      e.preventDefault();
      if (armedIdRef.current === last.id) {
        removeTagById(last.id);
      } else {
        setArmedId(last.id);
        setLiveStatus(`Selected ${last.label}. Press Backspace again to remove.`);
      }
      return;
    }

    if (e.key === "ArrowLeft" && draft.length === 0 && e.currentTarget.selectionStart === 0) {
      const list = itemsRef.current;
      const last = list[list.length - 1];
      if (last && armedIdRef.current !== last.id) {
        setArmedId(last.id);
        setLiveStatus(`Selected ${last.label}. Press Backspace again to remove.`);
      }
      return;
    }

    if (e.key === "Escape" && armedIdRef.current) {
      e.preventDefault();
      setArmedId(null);
      return;
    }

    if (armedIdRef.current && e.key !== "Shift" && e.key !== "Meta" && e.key !== "Control" && e.key !== "Alt") {
      setArmedId(null);
    }
  };

  return (
    <span className={`inline-flex w-[262px] max-w-full flex-col items-stretch justify-center select-none ${className}`}>
      <style>{`
        @keyframes ld-chip-exit {
          0% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(0.76); }
        }
      `}</style>

      <div
        ref={fieldRef}
        data-testid="tag-chip-input"
        data-count={items.length}
        data-armed={armedId ? "true" : "false"}
        onClick={() => {
          if (!disabledRef.current) {
            inputRef.current?.focus();
          }
        }}
        className={`relative w-full overflow-hidden rounded-[14px] transition-[background-color,box-shadow,height] duration-200 ease-out motion-reduce:transition-none ${
          disabled
            ? "pointer-events-none bg-[#F2F2F2] dark:bg-[#1E1E1E]"
            : focused
              ? "cursor-text bg-[#F2F2F2] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.16)] dark:bg-[#222222] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
              : "cursor-text bg-[#F2F2F2] [@media(hover:hover)]:hover:bg-[#EBEBEB] dark:bg-[#1E1E1E] dark:[@media(hover:hover)]:hover:bg-[#222222]"
        }`}
        style={{
          height: innerHeight ? `${innerHeight}px` : undefined,
          minHeight: "44px",
        }}
      >
        {/* Exiting ghost chips fade out cleanly in their previous coordinates while siblings slide via FLIP */}
        {exiting.map((g) => (
          <span
            key={g.id}
            aria-hidden="true"
            className={`pointer-events-none absolute z-0 inline-flex items-center gap-[3px] rounded-[8px] pl-[9px] pr-[5px] text-[12.5px] leading-none font-medium tracking-[-0.01em] ${
              g.armed
                ? "bg-[#EF4444]/12 text-[#DC2626] shadow-[inset_0_0_0_1px_rgba(220,38,38,0.36)] dark:bg-[#F87171]/16 dark:text-[#FCA5A5] dark:shadow-[inset_0_0_0_1px_rgba(248,113,113,0.42)]"
                : "bg-[#E2E2E2] text-[#171717] dark:bg-[#2E2E2E] dark:text-[#EAEAEA]"
            }`}
            style={{
              left: `${g.left}px`,
              top: `${g.top}px`,
              width: `${g.width}px`,
              height: `${g.height}px`,
              animation: `ld-chip-exit 190ms ${EASE_OUT} forwards`,
            }}
          >
            <span className="truncate">{g.label}</span>
            <span className="inline-flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[5px]">
              <svg viewBox="0 0 12 12" className="h-[9px] w-[9px]" fill="none">
                <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
          </span>
        ))}

        <div
          ref={innerRef}
          className="relative z-10 flex min-h-[44px] w-full flex-wrap items-center gap-[6px] px-[8px] py-[8px]"
        >
          {items.map((item) => {
            const isArmed = armedId === item.id;
            const isDup = dupId === item.id;
            return (
              <span
                key={item.id}
                ref={(el) => {
                  if (el) chipNodesRef.current.set(item.id, el);
                  else chipNodesRef.current.delete(item.id);
                }}
                data-tag-label={item.label}
                data-armed={isArmed ? "true" : "false"}
                className={`inline-flex h-[28px] max-w-full items-center gap-[3px] rounded-[8px] pl-[9px] pr-[5px] text-[12.5px] leading-none font-medium tracking-[-0.01em] transition-[background-color,color,box-shadow] duration-150 ease-out motion-reduce:transition-none ${
                  isArmed
                    ? "bg-[#EF4444]/12 text-[#DC2626] shadow-[inset_0_0_0_1px_rgba(220,38,38,0.36)] dark:bg-[#F87171]/16 dark:text-[#FCA5A5] dark:shadow-[inset_0_0_0_1px_rgba(248,113,113,0.42)]"
                    : isDup
                      ? "bg-[#DCDCDC] text-[#111111] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.28)] dark:bg-[#343434] dark:text-[#FFFFFF] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.34)]"
                      : "bg-[#E2E2E2] text-[#171717] dark:bg-[#2E2E2E] dark:text-[#EAEAEA]"
                }`}
              >
                <span className="truncate">{item.label}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${item.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeTagById(item.id);
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                  className={`inline-flex h-[16px] w-[16px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] transition-[background-color,color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 motion-reduce:transition-none ${
                    isArmed
                      ? "text-[#DC2626] [@media(hover:hover)]:hover:bg-[#EF4444]/15 [@media(hover:hover)]:hover:text-[#B91C1C] dark:text-[#FCA5A5] dark:[@media(hover:hover)]:hover:bg-[#F87171]/20 dark:[@media(hover:hover)]:hover:text-[#FECACA]"
                      : "text-[#737373] [@media(hover:hover)]:hover:bg-black/[0.08] [@media(hover:hover)]:hover:text-[#111111] dark:text-[#8A8A8A] dark:[@media(hover:hover)]:hover:bg-white/[0.1] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                  }`}
                >
                  <svg viewBox="0 0 12 12" className="h-[9px] w-[9px]" fill="none" aria-hidden="true">
                    <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
              </span>
            );
          })}

          <input
            ref={inputRef}
            type="text"
            disabled={disabled}
            aria-label={ariaLabel}
            value={draft}
            placeholder={items.length === 0 ? emptyPlaceholder : placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              setArmedId(null);
            }}
            onChange={(e) => {
              if (armedIdRef.current) setArmedId(null);
              const next = e.target.value;
              if (next.includes(",")) {
                const parts = next.split(",");
                const trailing = parts.pop() ?? "";
                addManyTags(parts);
                setDraft(trailing);
              } else {
                setDraft(next);
              }
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (/[,\n]/.test(pasted)) {
                e.preventDefault();
                addManyTags(pasted.split(/[,\n]+/));
              }
            }}
            onKeyDown={handleKeyDown}
            className="h-[28px] min-w-[56px] flex-1 bg-transparent px-[4px] text-[13px] leading-none font-normal tracking-[-0.01em] text-[#141414] outline-none placeholder:text-[#8A8A8A] dark:text-[#F2F2F2] dark:placeholder:text-[#6B6B6B]"
          />
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </span>
  );
}
