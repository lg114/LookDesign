"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface TagChipInputHandle {
  setDraft: (text: string) => void;
  addTag: (tag: string) => void;
  armLast: () => void;
  disarm: () => void;
  removeLast: () => void;
  reset: () => void;
}

export interface TagChipInputProps {
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (tags: string[]) => void;
  maxTags?: number;
  placeholder?: string;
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
const ARMED_CLS =
  "bg-[#EF4444]/12 text-[#DC2626] shadow-[inset_0_0_0_1px_rgba(220,38,38,0.36)] dark:bg-[#F87171]/16 dark:text-[#FCA5A5] dark:shadow-[inset_0_0_0_1px_rgba(248,113,113,0.42)]";
const BASE_CLS = "bg-[#E2E2E2] text-[#171717] dark:bg-[#2E2E2E] dark:text-[#EAEAEA]";
const DUP_CLS =
  "bg-[#DCDCDC] text-[#111111] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.28)] dark:bg-[#343434] dark:text-[#FFFFFF] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.34)]";

const CloseSvg = () => (
  <svg viewBox="0 0 12 12" className="h-[9px] w-[9px]" fill="none" aria-hidden="true">
    <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const normalizeTag = (raw: string) => raw.trim().replace(/\s+/g, " ");

function toTagItems(labels: readonly string[], nextSeq: () => number, prevMap?: Map<string, TagItem>): TagItem[] {
  const seen = new Set<string>();
  const out: TagItem[] = [];
  for (const raw of labels) {
    const label = normalizeTag(raw);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    const existing = prevMap?.get(key);
    out.push(existing ? { ...existing, label } : { id: `tag-${nextSeq()}`, label });
  }
  return out;
}

function flipNode(el: HTMLElement | null, prev: DOMRect | undefined | null, fr: DOMRect, duration: number) {
  if (!el || !prev || typeof el.animate !== "function") return;
  const curr = el.getBoundingClientRect();
  const dx = prev.left - (curr.left - fr.left);
  const dy = prev.top - (curr.top - fr.top);
  if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
    el.animate([{ transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` }, { transform: "translate(0px, 0px)" }], {
      duration,
      easing: EASE_OUT,
    });
  }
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
  const [internalItems, setInternalItems] = useState<TagItem[]>(() => toTagItems(defaultValue, () => ++seqRef.current));
  const isControlled = controlledValue !== undefined;

  const controlledItemsRef = useRef<TagItem[]>([]);
  const items = isControlled
    ? (controlledItemsRef.current = toTagItems(
        controlledValue,
        () => ++seqRef.current,
        new Map(controlledItemsRef.current.map((t) => [t.label.toLowerCase(), t]))
      ))
    : internalItems;

  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [dupId, setDupId] = useState<string | null>(null);
  const [exiting, setExiting] = useState<ExitingChip[]>([]);
  const [innerHeight, setInnerHeight] = useState<number | undefined>(undefined);
  const [liveStatus, setLiveStatus] = useState("");

  const dom = useRef({
    field: null as HTMLDivElement | null,
    inner: null as HTMLDivElement | null,
    input: null as HTMLInputElement | null,
    chips: new Map<string, HTMLElement>(),
  });

  const rt = useRef({
    prevRects: new Map<string, DOMRect>(),
    prevInputRect: null as DOMRect | null,
    enteringIds: new Set<string>(),
    items,
    armedId,
    disabled,
    reduced: false,
    onChange,
    dupTimer: null as number | null,
    exitTimers: [] as number[],
  });

  useEffect(() => {
    rt.current.items = items;
    rt.current.armedId = armedId;
    rt.current.onChange = onChange;
  }, [items, armedId, onChange]);

  useEffect(() => {
    rt.current.disabled = disabled;
    if (disabled) { setFocused(false); setArmedId(null); setDupId(null); }
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { rt.current.reduced = mq.matches; };
    sync();
    mq.addEventListener("change", sync);
    const r = rt.current;
    return () => {
      mq.removeEventListener("change", sync);
      if (r.dupTimer !== null) window.clearTimeout(r.dupTimer);
      for (const id of r.exitTimers) window.clearTimeout(id);
    };
  }, []);

  useLayoutEffect(() => {
    const el = dom.current.inner;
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
    const field = dom.current.field;
    if (!field) return;
    const fr = field.getBoundingClientRect();
    const map = new Map<string, DOMRect>();
    dom.current.chips.forEach((node, id) => {
      const r = node.getBoundingClientRect();
      map.set(id, new DOMRect(r.left - fr.left, r.top - fr.top, r.width, r.height));
    });
    rt.current.prevRects = map;
    if (dom.current.input) {
      const ir = dom.current.input.getBoundingClientRect();
      rt.current.prevInputRect = new DOMRect(ir.left - fr.left, ir.top - fr.top, ir.width, ir.height);
    }
  }, []);

  const pulseDuplicate = useCallback((id: string, label: string) => {
    setDupId(id);
    setLiveStatus(`${label} already added`);
    if (rt.current.dupTimer !== null) window.clearTimeout(rt.current.dupTimer);
    rt.current.dupTimer = window.setTimeout(() => setDupId((p) => (p === id ? null : p)), 520);
    const node = dom.current.chips.get(id);
    if (!rt.current.reduced && node && typeof node.animate === "function") {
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
  }, []);

  const commitList = useCallback(
    (nextList: TagItem[]) => {
      if (!isControlled) setInternalItems(nextList);
      rt.current.onChange?.(nextList.map((t) => t.label));
    },
    [isControlled]
  );

  const addOneTag = useCallback(
    (raw: string, options?: { announce?: boolean; clearDraft?: boolean }) => {
      const label = normalizeTag(raw);
      if (!label) return false;
      const cur = rt.current.items;
      const existing = cur.find((t) => t.label.toLowerCase() === label.toLowerCase());
      if (existing) {
        pulseDuplicate(existing.id, existing.label);
        if (options?.clearDraft) setDraft("");
        return false;
      }
      if (cur.length >= maxTags) {
        if (!rt.current.reduced && dom.current.field && typeof dom.current.field.animate === "function") {
          dom.current.field.animate(
            [
              { transform: "translate(0px, 0px)" },
              { transform: "translate(-5px, 0px)" },
              { transform: "translate(4px, 0px)" },
              { transform: "translate(-2px, 0px)" },
              { transform: "translate(0px, 0px)" },
            ],
            { duration: 240, easing: EASE_OUT }
          );
        }
        setLiveStatus(`Maximum ${maxTags} tags`);
        return false;
      }

      capturePositions();
      const newItem: TagItem = { id: `tag-${nextId()}`, label };
      rt.current.enteringIds.add(newItem.id);
      setArmedId(null);
      if (options?.clearDraft) setDraft("");
      commitList([...cur, newItem]);
      if (options?.announce !== false) setLiveStatus(`Added ${label}`);
      return true;
    },
    [capturePositions, commitList, maxTags, nextId, pulseDuplicate]
  );

  const addManyTags = useCallback(
    (rawList: string[]) => {
      const cur = rt.current.items;
      const seen = new Set(cur.map((t) => t.label.toLowerCase()));
      const additions: TagItem[] = [];
      for (const raw of rawList) {
        const label = normalizeTag(raw);
        const key = label.toLowerCase();
        if (!label || seen.has(key)) continue;
        if (cur.length + additions.length >= maxTags) break;
        seen.add(key);
        const item: TagItem = { id: `tag-${nextId()}`, label };
        rt.current.enteringIds.add(item.id);
        additions.push(item);
      }
      if (!additions.length) return;
      capturePositions();
      setArmedId(null);
      setDraft("");
      commitList([...cur, ...additions]);
      setLiveStatus(`Added ${additions.map((t) => t.label).join(", ")}`);
    },
    [capturePositions, commitList, maxTags, nextId]
  );

  const removeTagById = useCallback(
    (id: string, options?: { announce?: boolean }) => {
      const cur = rt.current.items;
      const target = cur.find((t) => t.id === id);
      if (!target) return;

      const field = dom.current.field;
      const node = dom.current.chips.get(id);
      if (field && node && !rt.current.reduced) {
        const fr = field.getBoundingClientRect();
        const r = node.getBoundingClientRect();
        const ghost: ExitingChip = {
          id: `${id}-exit-${nextId()}`,
          label: target.label,
          left: r.left - fr.left,
          top: r.top - fr.top,
          width: r.width,
          height: r.height,
          armed: rt.current.armedId === id,
        };
        setExiting((prev) => [...prev, ghost]);
        rt.current.exitTimers.push(window.setTimeout(() => setExiting((p) => p.filter((g) => g.id !== ghost.id)), 220));
      }

      capturePositions();
      setArmedId((p) => (p === id ? null : p));
      commitList(cur.filter((t) => t.id !== id));
      if (options?.announce !== false) setLiveStatus(`Removed ${target.label}`);
    },
    [capturePositions, commitList, nextId]
  );

  useLayoutEffect(() => {
    const field = dom.current.field;
    const r = rt.current;
    if (!field || r.reduced) {
      r.enteringIds.clear(); r.prevRects.clear(); r.prevInputRect = null;
      return;
    }
    const fr = field.getBoundingClientRect();
    dom.current.chips.forEach((node, id) => {
      if (r.enteringIds.has(id)) {
        r.enteringIds.delete(id);
        if (typeof node.animate === "function") {
          node.animate(
            [
              { opacity: 0, transform: "translate(-5px, 0px) scale(0.84)" },
              { opacity: 1, transform: "translate(0px, 0px) scale(1)" },
            ],
            { duration: 280, easing: EASE_POP }
          );
        }
        return;
      }
      flipNode(node, r.prevRects.get(id), fr, 250);
    });
    flipNode(dom.current.input, r.prevInputRect, fr, 240);
    r.enteringIds.clear();
    r.prevRects.clear();
    r.prevInputRect = null;
  }, [items]);

  useEffect(() => {
    if (!armedId || rt.current.reduced) return;
    const node = dom.current.chips.get(armedId);
    if (node && typeof node.animate === "function") {
      node.animate([{ transform: "scale(1)" }, { transform: "scale(1.045)" }, { transform: "scale(1)" }], { duration: 190, easing: EASE_OUT });
    }
  }, [armedId]);

  useImperativeHandle(
    ref,
    () => ({
      setDraft: (text) => { setArmedId(null); setDraft(text); },
      addTag: (tag) => { addOneTag(tag, { announce: false, clearDraft: true }); },
      armLast: () => { const last = rt.current.items.at(-1); if (last) setArmedId(last.id); },
      disarm: () => setArmedId(null),
      removeLast: () => { const last = rt.current.items.at(-1); if (last) removeTagById(last.id, { announce: false }); },
      reset: () => {
        setArmedId(null); setDupId(null); setDraft(""); setExiting([]);
        if (!isControlled) { capturePositions(); setInternalItems(toTagItems(defaultValue, nextId)); }
      },
    }),
    [addOneTag, capturePositions, defaultValue, isControlled, nextId, removeTagById]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (rt.current.disabled) return;
    const trimmed = draft.trim();
    if (e.key === "Enter" || e.key === ",") {
      if (trimmed) { e.preventDefault(); addOneTag(trimmed, { clearDraft: true }); }
      else if (e.key === ",") e.preventDefault();
      return;
    }
    if (e.key === "Backspace" && !draft.length) {
      const last = rt.current.items.at(-1);
      if (!last) return;
      e.preventDefault();
      if (rt.current.armedId === last.id) removeTagById(last.id);
      else { setArmedId(last.id); setLiveStatus(`Selected ${last.label}. Press Backspace again to remove.`); }
      return;
    }
    if (e.key === "ArrowLeft" && !draft.length && e.currentTarget.selectionStart === 0) {
      const last = rt.current.items.at(-1);
      if (last && rt.current.armedId !== last.id) {
        setArmedId(last.id);
        setLiveStatus(`Selected ${last.label}. Press Backspace again to remove.`);
      }
      return;
    }
    if (e.key === "Escape" && rt.current.armedId) { e.preventDefault(); setArmedId(null); return; }
    if (rt.current.armedId && !["Shift", "Meta", "Control", "Alt"].includes(e.key)) setArmedId(null);
  };

  return (
    <span className={`inline-flex w-[262px] max-w-full flex-col items-stretch justify-center select-none ${className}`}>
      <style>{`@keyframes ld-chip-exit{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.76)}}`}</style>

      <div
        ref={(el) => { dom.current.field = el; }}
        data-testid="tag-chip-input"
        data-count={items.length}
        data-armed={armedId ? "true" : "false"}
        onClick={() => { if (!rt.current.disabled) dom.current.input?.focus(); }}
        className={`relative w-full overflow-hidden rounded-[14px] transition-[background-color,box-shadow,height] duration-200 ease-out motion-reduce:transition-none ${
          disabled
            ? "pointer-events-none bg-[#F2F2F2] dark:bg-[#1E1E1E]"
            : focused
              ? "cursor-text bg-[#F2F2F2] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.16)] dark:bg-[#222222] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
              : "cursor-text bg-[#F2F2F2] [@media(hover:hover)]:hover:bg-[#EBEBEB] dark:bg-[#1E1E1E] dark:[@media(hover:hover)]:hover:bg-[#222222]"
        }`}
        style={{ height: innerHeight ? `${innerHeight}px` : undefined, minHeight: "44px" }}
      >
        {exiting.map((g) => (
          <span
            key={g.id}
            aria-hidden="true"
            className={`pointer-events-none absolute z-0 inline-flex items-center gap-[3px] rounded-[8px] pl-[9px] pr-[5px] text-[12.5px] leading-none font-medium tracking-[-0.01em] ${g.armed ? ARMED_CLS : BASE_CLS}`}
            style={{ left: `${g.left}px`, top: `${g.top}px`, width: `${g.width}px`, height: `${g.height}px`, animation: `ld-chip-exit 190ms ${EASE_OUT} forwards` }}
          >
            <span className="truncate">{g.label}</span>
            <span className="inline-flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[5px]"><CloseSvg /></span>
          </span>
        ))}

        <div ref={(el) => { dom.current.inner = el; }} className="relative z-10 flex min-h-[44px] w-full flex-wrap items-center gap-[6px] px-[8px] py-[8px]">
          {items.map((item) => {
            const isArmed = armedId === item.id;
            const isDup = dupId === item.id;
            return (
              <span
                key={item.id}
                ref={(el) => { if (el) dom.current.chips.set(item.id, el); else dom.current.chips.delete(item.id); }}
                data-tag-label={item.label}
                data-armed={isArmed ? "true" : "false"}
                className={`inline-flex h-[28px] max-w-full items-center gap-[3px] rounded-[8px] pl-[9px] pr-[5px] text-[12.5px] leading-none font-medium tracking-[-0.01em] transition-[background-color,color,box-shadow] duration-150 ease-out motion-reduce:transition-none ${
                  isArmed ? ARMED_CLS : isDup ? DUP_CLS : BASE_CLS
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
                    dom.current.input?.focus({ preventScroll: true });
                  }}
                  className={`inline-flex h-[16px] w-[16px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] transition-[background-color,color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 motion-reduce:transition-none ${
                    isArmed
                      ? "text-[#DC2626] [@media(hover:hover)]:hover:bg-[#EF4444]/15 [@media(hover:hover)]:hover:text-[#B91C1C] dark:text-[#FCA5A5] dark:[@media(hover:hover)]:hover:bg-[#F87171]/20 dark:[@media(hover:hover)]:hover:text-[#FECACA]"
                      : "text-[#737373] [@media(hover:hover)]:hover:bg-black/[0.08] [@media(hover:hover)]:hover:text-[#111111] dark:text-[#8A8A8A] dark:[@media(hover:hover)]:hover:bg-white/[0.1] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                  }`}
                >
                  <CloseSvg />
                </button>
              </span>
            );
          })}

          <input
            ref={(el) => { dom.current.input = el; }}
            type="text"
            disabled={disabled}
            aria-label={ariaLabel}
            value={draft}
            placeholder={items.length === 0 ? emptyPlaceholder : placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); setArmedId(null); }}
            onChange={(e) => {
              if (rt.current.armedId) setArmedId(null);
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
              if (/[,\n]/.test(pasted)) { e.preventDefault(); addManyTags(pasted.split(/[,\n]+/)); }
            }}
            onKeyDown={handleKeyDown}
            className="h-[28px] min-w-[56px] flex-1 bg-transparent px-[4px] text-[13px] leading-none font-normal tracking-[-0.01em] text-[#141414] outline-none placeholder:text-[#8A8A8A] dark:text-[#F2F2F2] dark:placeholder:text-[#6B6B6B]"
          />
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveStatus}</span>
    </span>
  );
}
