"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";

export interface MentionPerson {
  id: string;
  name: string;
  role: string;
  initials: string;
  avatarUrl?: string;
  fallbackBg?: string;
  online?: boolean;
}

export interface InlineMentionAutocompleteHandle {
  previewDraft: (draft: string) => void;
  previewHighlight: (index: number) => void;
  previewInsert: (personId: string) => void;
  previewArmLast: (armed: boolean) => void;
  previewPopLast: () => void;
  reset: () => void;
}

export interface InlineMentionAutocompleteProps {
  people?: MentionPerson[];
  prefix?: string;
  onMentionsChange?: (mentions: MentionPerson[]) => void;
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_MENTION_PEOPLE: MentionPerson[] = [
  { id: "ava", name: "Ava Lin", role: "Design", initials: "AL", fallbackBg: "#262626", online: true },
  { id: "marcus", name: "Marcus Reed", role: "Motion", initials: "MR", fallbackBg: "#3A3532", online: true },
  { id: "sora", name: "Sora Kato", role: "Systems", initials: "SK", fallbackBg: "#2E3744", online: true },
  { id: "elena", name: "Elena Cruz", role: "Product", initials: "EC", fallbackBg: "#2E3E37", online: false },
  { id: "jonas", name: "Jonas Tan", role: "Frontend", initials: "JT", fallbackBg: "#443C35", online: false },
];

const ROW_STEP = 34, MAX_VISIBLE_ROWS = 4;
const VIS_K = 490, VIS_DAMP = 2 * Math.sqrt(VIS_K) * 0.78;
const POS_K = 430, POS_DAMP = 2 * Math.sqrt(POS_K) * 0.82;

export const InlineMentionAutocomplete = forwardRef<InlineMentionAutocompleteHandle, InlineMentionAutocompleteProps>(
  function InlineMentionAutocomplete({ people = DEFAULT_MENTION_PEOPLE, prefix = "Loop in", onMentionsChange, disabled = false, className = "" }, ref) {
    const listboxId = useId();
    const [mentions, setMentions] = useState<MentionPerson[]>([]);
    const [draft, setDraft] = useState("");
    const [focused, setFocused] = useState(false);
    const [highlightIdx, setHighlightIdx] = useState(0);
    const [armedIndex, setArmedIndex] = useState<number | null>(null);
    const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(() => new Set());
    const [statusMsg, setStatusMsg] = useState("");
    const [reducedMotion, setReducedMotion] = useState(false);

    const dom = useRef<{
      stage: HTMLDivElement | null; lift: HTMLDivElement | null; box: HTMLDivElement | null;
      input: HTMLInputElement | null; menu: HTMLDivElement | null;
    }>({ stage: null, lift: null, box: null, input: null, menu: null });

    const rt = useRef({
      menuOpen: false, reduced: false, anchor: { x: 84, y: 48 },
      vis: 0, vVis: 0, x: 84, vx: 0, y: 48, vy: 0, snapped: false, wake: () => {},
    });

    const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(draft);
    const mentionQuery = atMatch ? atMatch[1].toLowerCase() : null;
    const isTriggerActive = mentionQuery !== null;

    const mentionedIds = useMemo(() => new Set(mentions.map((m) => m.id)), [mentions]);
    const candidates = useMemo(() => {
      if (mentionQuery === null) return [];
      const avail = people.filter((p) => !mentionedIds.has(p.id));
      return (mentionQuery ? avail.filter((p) => p.name.toLowerCase().includes(mentionQuery) || p.role.toLowerCase().includes(mentionQuery)) : avail).slice(0, MAX_VISIBLE_ROWS);
    }, [people, mentionedIds, mentionQuery]);

    const menuOpen = isTriggerActive && candidates.length > 0;
    const safeHighlightIdx = candidates.length > 0 ? Math.max(0, Math.min(candidates.length - 1, highlightIdx)) : 0;

    useEffect(() => { if (highlightIdx >= candidates.length) setHighlightIdx(0); }, [highlightIdx, candidates.length]);

    const computeAnchor = useCallback(() => {
      const { lift, box, input, menu } = dom.current;
      if (!lift || !box || !input) return null;
      const lr = lift.getBoundingClientRect(), br = box.getBoundingClientRect(), ir = input.getBoundingClientRect();
      if (lr.width <= 0 || br.height <= 0) return null;
      const menuW = menu && menu.getBoundingClientRect().width > 0 ? menu.getBoundingClientRect().width : 212;
      return { x: Math.max(0, Math.min(lr.width - menuW, ir.left - lr.left)), y: br.bottom - lr.top + 6 };
    }, []);

    const applyFrame = useCallback(() => {
      const st = rt.current, p = Math.max(0, Math.min(1.08, st.vis));
      if (dom.current.lift) {
        const liftY = -56 * p;
        dom.current.lift.style.transform = Math.abs(liftY) < 0.03 ? "none" : `translate(0px, ${liftY.toFixed(2)}px)`;
      }
      const menu = dom.current.menu;
      if (!menu) return;
      const op = Math.max(0, Math.min(1, p));
      menu.style.opacity = op.toFixed(3);
      menu.style.transform = `translate(${st.x.toFixed(2)}px, ${(st.y + (1 - p) * -6).toFixed(2)}px) scale(${(0.94 + p * 0.06).toFixed(4)})`;
      menu.style.pointerEvents = op > 0.25 ? "auto" : "none";
    }, []);

    const snapMenu = useCallback(() => {
      const st = rt.current, anchor = computeAnchor();
      if (anchor) st.anchor = anchor;
      if (st.menuOpen && anchor) { st.x = anchor.x; st.y = anchor.y; st.vx = st.vy = st.vVis = 0; st.vis = 1; st.snapped = true; }
      else { st.vis = st.vVis = 0; st.snapped = false; }
      applyFrame();
    }, [computeAnchor, applyFrame]);

    useEffect(() => {
      if (typeof window === "undefined") return;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => { rt.current.reduced = mq.matches; setReducedMotion(mq.matches); if (mq.matches) snapMenu(); };
      update(); mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapMenu]);

    useEffect(() => {
      const stage = dom.current.stage;
      if (!stage || typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(() => {
        if (stage.getBoundingClientRect().width <= 0) return;
        const anchor = computeAnchor();
        if (anchor) { rt.current.anchor = anchor; rt.current.wake(); }
      });
      ro.observe(stage);
      return () => ro.disconnect();
    }, [computeAnchor]);

    useLayoutEffect(() => {
      rt.current.menuOpen = menuOpen;
      const anchor = computeAnchor();
      if (anchor) rt.current.anchor = anchor;
      if (rt.current.reduced) snapMenu();
      else rt.current.wake();
    }, [menuOpen, mentions.length, draft, computeAnchor, snapMenu]);

    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = rt.current;
        if (st.reduced) { snapMenu(); lastTs = 0; return; }

        const visTarget = st.menuOpen ? 1 : 0;
        st.vVis += ((visTarget - st.vis) * VIS_K - st.vVis * VIS_DAMP) * dt;
        st.vis += st.vVis * dt;
        if (visTarget === 1 && !st.snapped) { st.x = st.anchor.x; st.y = st.anchor.y; st.vx = st.vy = 0; st.snapped = true; }
        else {
          st.vx += ((st.anchor.x - st.x) * POS_K - st.vx * POS_DAMP) * dt; st.x += st.vx * dt;
          st.vy += ((st.anchor.y - st.y) * POS_K - st.vy * POS_DAMP) * dt; st.y += st.vy * dt;
        }
        if (visTarget === 0 && st.vis <= 0.015 && Math.abs(st.vVis) < 0.04) { st.vis = st.vVis = 0; st.snapped = false; }

        const settled = Math.abs(visTarget - st.vis) < 0.002 && Math.abs(st.vVis) < 0.005 && Math.abs(st.anchor.x - st.x) < 0.05 && Math.abs(st.vx) < 0.15 && Math.abs(st.anchor.y - st.y) < 0.05 && Math.abs(st.vy) < 0.15;
        if (settled) {
          st.vis = visTarget; st.vVis = 0;
          if (visTarget === 1) { st.x = st.anchor.x; st.y = st.anchor.y; st.vx = st.vy = 0; }
          else st.snapped = false;
        }
        applyFrame();
        if (!settled) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      const r = rt.current;
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapMenu]);

    useEffect(() => {
      if (!menuOpen && armedIndex === null) return;
      const onDown = (e: PointerEvent) => {
        if (dom.current.stage && !dom.current.stage.contains(e.target as Node)) {
          setArmedIndex(null); setFocused(false); setDraft((p) => (p.trim() === "@" ? "" : p));
        }
      };
      document.addEventListener("pointerdown", onDown);
      return () => document.removeEventListener("pointerdown", onDown);
    }, [menuOpen, armedIndex]);

    const insertMention = useCallback((person: MentionPerson, focusAfter = true) => {
      setMentions((prev) => {
        if (prev.some((m) => m.id === person.id)) return prev;
        const next = [...prev, person]; onMentionsChange?.(next); return next;
      });
      setDraft(""); setArmedIndex(null); setHighlightIdx(0); setStatusMsg(`Mentioned ${person.name}`);
      if (focusAfter) requestAnimationFrame(() => dom.current.input?.focus());
    }, [onMentionsChange]);

    const removeMentionAt = (idx: number) => {
      setMentions((prev) => {
        const target = prev[idx];
        if (!target) return prev;
        const next = prev.filter((_, i) => i !== idx);
        setStatusMsg(`Removed ${target.name}`); onMentionsChange?.(next); return next;
      });
      setArmedIndex(null);
    };

    const triggerAtMenu = () => {
      if (disabled) return;
      setArmedIndex(null);
      if (!isTriggerActive && mentions.length < people.length) {
        setDraft((p) => (p === "" || p.endsWith(" ") ? `${p}@` : `${p} @`));
        setHighlightIdx(0);
      }
      requestAnimationFrame(() => dom.current.input?.focus());
    };

    useImperativeHandle(ref, () => ({
      previewDraft: (d) => { setArmedIndex(null); setDraft(d); setHighlightIdx(0); },
      previewHighlight: (i) => setHighlightIdx(i),
      previewInsert: (id) => { const f = people.find((p) => p.id === id); if (f) insertMention(f, false); },
      previewArmLast: (armed) => setMentions((p) => { setArmedIndex(armed && p.length > 0 ? p.length - 1 : null); return p; }),
      previewPopLast: () => { setMentions((p) => { if (!p.length) return p; const n = p.slice(0, -1); onMentionsChange?.(n); return n; }); setArmedIndex(null); },
      reset: () => { setMentions([]); setDraft(""); setArmedIndex(null); setHighlightIdx(0); setFocused(false); onMentionsChange?.([]); },
    }), [people, insertMention, onMentionsChange]);

    const renderAvatar = (person: MentionPerson, size: number) => (
      <span style={{ width: size, height: size, backgroundColor: person.fallbackBg ?? "#262626" }} className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-[8px] leading-none font-semibold text-[#FAFAFA] ring-1 ring-inset ring-black/[0.06] dark:ring-0">
        {person.avatarUrl && !failedImgs.has(person.id) ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={person.avatarUrl} alt="" draggable={false} decoding="async" onError={() => setFailedImgs((p) => p.has(person.id) ? p : new Set(p).add(person.id))} className="h-full w-full object-cover object-center" />
        ) : <span aria-hidden="true">{person.initials}</span>}
      </span>
    );

    return (
      <div ref={(el) => { dom.current.stage = el; }} className={`relative flex h-full w-full max-w-[308px] items-center justify-center select-none ${className}`}>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{statusMsg}</span>

        <div ref={(el) => { dom.current.lift = el; }} className="relative w-full">
          <div
            ref={(el) => { dom.current.box = el; }}
            onClick={() => { if (!disabled) { if (!isTriggerActive && draft === "" && mentions.length === 0) triggerAtMenu(); else dom.current.input?.focus(); } }}
            className={`relative flex min-h-[42px] w-full cursor-text flex-wrap items-center gap-x-1.5 gap-y-1.5 rounded-[12px] bg-[#F4F4F4] px-3 py-2 text-[14px] leading-none tracking-[-0.01em] transition-[background-color,box-shadow] duration-150 dark:bg-[#1F1F1F] ${focused || menuOpen ? "ring-1 ring-inset ring-black/[0.14] dark:bg-[#242424] dark:ring-0" : "ring-1 ring-inset ring-black/[0.06] dark:ring-0"}`}
          >
            <span className="shrink-0 text-[13.5px] font-normal text-[#575757] dark:text-[#9A9A9A]">{prefix}</span>

            {mentions.map((person, idx) => (
              <span
                key={person.id}
                style={reducedMotion ? undefined : { animation: "ld-mention-chip-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both" }}
                className={`inline-flex h-[24px] shrink-0 items-center gap-1.5 rounded-full pr-1.5 pl-[3px] text-[12px] leading-none font-medium transition-[background-color,color,box-shadow] duration-150 ${
                  armedIndex === idx ? "bg-[#FEE2E2] text-[#B91C1C] ring-1 ring-[#DC2626]/25 dark:bg-[#EF4444]/20 dark:text-[#FCA5A5] dark:ring-[#EF4444]/35" : "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.06] dark:bg-[#2B2B2B] dark:text-[#FAFAFA] dark:ring-0"
                }`}
              >
                {renderAvatar(person, 18)}
                <span>{person.name}</span>
                <button
                  type="button" disabled={disabled} aria-label={`Remove ${person.name}`}
                  onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); removeMentionAt(idx); }}
                  className="inline-flex h-[15px] w-[15px] cursor-pointer items-center justify-center rounded-full text-current opacity-45 transition-[opacity,background-color] duration-150 hover:bg-black/[0.08] hover:opacity-100 dark:hover:bg-white/[0.12]"
                >
                  <svg viewBox="0 0 12 12" className="h-[8.5px] w-[8.5px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M3 3 9 9M9 3 3 9" /></svg>
                </button>
              </span>
            ))}

            <input
              ref={(el) => { dom.current.input = el; }} type="text" disabled={disabled} value={draft}
              role="combobox" aria-controls={listboxId} aria-expanded={menuOpen} aria-autocomplete="list"
              aria-label="Type @ to mention a collaborator" placeholder={mentions.length === 0 ? "@name" : ""}
              onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              onChange={(e) => { setArmedIndex(null); setDraft(e.target.value); }}
              onKeyDown={(e) => {
                if (disabled) return;
                if (menuOpen) {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setHighlightIdx((p) => (p + (e.key === "ArrowDown" ? 1 : candidates.length - 1)) % candidates.length); return; }
                  if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); if (candidates[safeHighlightIdx]) insertMention(candidates[safeHighlightIdx], true); return; }
                  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setDraft(""); return; }
                }
                if (e.key === "Backspace" && draft === "" && mentions.length > 0) {
                  e.preventDefault();
                  const last = mentions.length - 1;
                  if (armedIndex === last) removeMentionAt(last);
                  else { setArmedIndex(last); setStatusMsg(`Press Backspace again to remove ${mentions[last].name}`); }
                  return;
                }
                if (e.key === "Escape" && armedIndex !== null) { e.preventDefault(); setArmedIndex(null); }
              }}
              className="min-w-[44px] flex-1 bg-transparent text-[13.5px] leading-none text-[#141414] outline-none placeholder:text-[#8A8A8A] dark:text-[#FAFAFA] dark:placeholder:text-[#666666]"
            />

            {!isTriggerActive && mentions.length < people.length ? (
              <button
                type="button" disabled={disabled} aria-label="Insert @mention" title="Mention collaborator (@)"
                onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); triggerAtMenu(); }}
                className="inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[12.5px] leading-none font-medium text-[#6E6E6E] transition-[background-color,color,transform] duration-150 active:scale-[0.92] [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#8A8A8A] dark:[@media(hover:hover)]:hover:bg-white/[0.08] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
              >
                @
              </button>
            ) : null}
          </div>

          <div
            ref={(el) => { dom.current.menu = el; }} id={listboxId} role="listbox" aria-label="Collaborator suggestions" aria-hidden={!menuOpen}
            onPointerDown={(e) => e.preventDefault()}
            className="absolute top-0 left-0 z-30 w-[212px] overflow-hidden rounded-[13px] bg-[#FFFFFF] p-1 ring-1 ring-black/[0.06] shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)] dark:bg-[#222222] dark:ring-0 dark:shadow-none"
            style={{ opacity: 0, pointerEvents: "none" }}
          >
            <div className="relative flex flex-col gap-[2px]">
              {candidates.length > 0 ? (
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[32px] rounded-[9px] bg-black/[0.055] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-white/[0.085]" style={{ transform: `translate(0px, ${safeHighlightIdx * ROW_STEP}px)` }} />
              ) : null}
              {candidates.map((person, idx) => (
                <button
                  key={person.id} type="button" role="option" tabIndex={-1} aria-selected={idx === safeHighlightIdx}
                  onPointerEnter={() => setHighlightIdx(idx)} onClick={() => insertMention(person, true)}
                  className="relative z-10 flex h-[32px] w-full cursor-pointer items-center justify-between gap-2 rounded-[9px] px-2 text-left transition-transform duration-150 active:scale-[0.985]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="relative inline-flex shrink-0">
                      {renderAvatar(person, 20)}
                      {person.online ? <span aria-hidden="true" className="absolute -right-[1px] -bottom-[1px] h-[6.5px] w-[6.5px] rounded-full bg-[#16A34A] ring-[1.5px] ring-[#FFFFFF] dark:bg-[#4ADE80] dark:ring-[#202020]" /> : null}
                    </span>
                    <span className={`truncate text-[12.5px] leading-none tracking-[-0.01em] transition-colors duration-150 ${idx === safeHighlightIdx ? "font-medium text-[#141414] dark:text-[#FAFAFA]" : "font-normal text-[#383838] dark:text-[#D4D4D4]"}`}>
                      {person.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] leading-none text-[#767676] dark:text-[#848484]">{person.role}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <style>{`@keyframes ld-mention-chip-in{from{opacity:0;transform:scale(0.84) translate(-4px,0px)}to{opacity:1;transform:scale(1) translate(0px,0px)}}`}</style>
      </div>
    );
  }
);
