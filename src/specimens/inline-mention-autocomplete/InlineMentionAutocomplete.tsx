"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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
  /** Preview typing draft text (e.g. "@" or "@av") without stealing page focus. */
  previewDraft: (draft: string) => void;
  /** Preview moving the highlighted suggestion row index. */
  previewHighlight: (index: number) => void;
  /** Preview inserting a collaborator by id. */
  previewInsert: (personId: string) => void;
  /** Preview arming the trailing mention chip for two-step Backspace deletion. */
  previewArmLast: (armed: boolean) => void;
  /** Preview removing the trailing mention chip. */
  previewPopLast: () => void;
  /** Reset back to clean resting state. */
  reset: () => void;
}

export interface InlineMentionAutocompleteProps {
  people?: MentionPerson[];
  /** Leading static prompt word inside the inline sentence (default `"Loop in"`). */
  prefix?: string;
  /** Called whenever the list of mentioned people changes. */
  onMentionsChange?: (mentions: MentionPerson[]) => void;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_MENTION_PEOPLE: MentionPerson[] = [
  {
    id: "ava",
    name: "Ava Lin",
    role: "Design",
    initials: "AL",
    fallbackBg: "#262626",
    online: true,
  },
  {
    id: "marcus",
    name: "Marcus Reed",
    role: "Motion",
    initials: "MR",
    fallbackBg: "#3A3532",
    online: true,
  },
  {
    id: "sora",
    name: "Sora Kato",
    role: "Systems",
    initials: "SK",
    fallbackBg: "#2E3744",
    online: true,
  },
  {
    id: "elena",
    name: "Elena Cruz",
    role: "Product",
    initials: "EC",
    fallbackBg: "#2E3E37",
    online: false,
  },
  {
    id: "jonas",
    name: "Jonas Tan",
    role: "Frontend",
    initials: "JT",
    fallbackBg: "#443C35",
    online: false,
  },
];

const ROW_H = 32;
const ROW_GAP = 2;
const ROW_STEP = ROW_H + ROW_GAP;
const MAX_VISIBLE_ROWS = 4;

// 2nd-order spring tuning for floating mention popover
const MENU_VIS_K = 490;
const MENU_VIS_DAMP = 2 * Math.sqrt(MENU_VIS_K) * 0.78;
const MENU_POS_K = 430;
const MENU_POS_DAMP = 2 * Math.sqrt(MENU_POS_K) * 0.82;

export const InlineMentionAutocomplete = forwardRef<
  InlineMentionAutocompleteHandle,
  InlineMentionAutocompleteProps
>(function InlineMentionAutocomplete(
  {
    people = DEFAULT_MENTION_PEOPLE,
    prefix = "Loop in",
    onMentionsChange,
    disabled = false,
    className = "",
  },
  ref
) {
  const listboxId = useId();
  const [mentions, setMentions] = useState<MentionPerson[]>([]);
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [armedIndex, setArmedIndex] = useState<number | null>(null);
  const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(() => new Set());
  const [statusMsg, setStatusMsg] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const liftRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const menuOpenRef = useRef(false);
  const reducedRef = useRef(false);
  const targetAnchorRef = useRef<{ x: number; y: number }>({ x: 84, y: 48 });

  const springsRef = useRef({
    vis: 0,
    vVis: 0,
    x: 84,
    vx: 0,
    y: 48,
    vy: 0,
    snapped: false,
  });

  const wakeRef = useRef<() => void>(() => {});

  // Detect active `@query` token at the end of the draft input
  const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(draft);
  const mentionQuery = atMatch ? atMatch[1].toLowerCase() : null;
  const isTriggerActive = mentionQuery !== null;

  const mentionedIdSet = useMemo(() => new Set(mentions.map((m) => m.id)), [mentions]);

  const candidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const available = people.filter((p) => !mentionedIdSet.has(p.id));
    const filtered = mentionQuery
      ? available.filter(
          (p) =>
            p.name.toLowerCase().includes(mentionQuery) ||
            p.role.toLowerCase().includes(mentionQuery)
        )
      : available;
    return filtered.slice(0, MAX_VISIBLE_ROWS);
  }, [people, mentionedIdSet, mentionQuery]);

  const menuOpen = isTriggerActive && candidates.length > 0;
  const safeHighlightIdx =
    candidates.length > 0 ? Math.max(0, Math.min(candidates.length - 1, highlightIdx)) : 0;

  // Keep highlight index bounded when filter narrows
  useEffect(() => {
    if (highlightIdx >= candidates.length) {
      setHighlightIdx(0);
    }
  }, [highlightIdx, candidates.length]);

  const computeMenuAnchor = useCallback(() => {
    const lift = liftRef.current;
    const box = boxRef.current;
    const input = inputRef.current;
    const menu = menuRef.current;
    if (!lift || !box || !input) return null;

    const lr = lift.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    if (lr.width <= 0 || br.height <= 0) return null;

    const menuW = menu && menu.getBoundingClientRect().width > 0 ? menu.getBoundingClientRect().width : 212;
    const rawX = ir.left - lr.left;
    const clampedX = Math.max(0, Math.min(lr.width - menuW, rawX));
    const y = br.bottom - lr.top + 6;
    return { x: clampedX, y };
  }, []);

  const applyFrame = useCallback(() => {
    const st = springsRef.current;
    const p = Math.max(0, Math.min(1.08, st.vis));

    const lift = liftRef.current;
    if (lift) {
      const liftY = -56 * p;
      lift.style.transform =
        Math.abs(liftY) < 0.03 ? "none" : `translate(0px, ${liftY.toFixed(2)}px)`;
    }

    const menu = menuRef.current;
    if (!menu) return;
    const op = Math.max(0, Math.min(1, p));
    const dropY = (1 - p) * -6;
    const scale = 0.94 + p * 0.06;

    menu.style.opacity = op.toFixed(3);
    menu.style.transform = `translate(${st.x.toFixed(2)}px, ${(st.y + dropY).toFixed(2)}px) scale(${scale.toFixed(4)})`;
    menu.style.pointerEvents = op > 0.25 ? "auto" : "none";
  }, []);

  const snapMenu = useCallback(() => {
    const st = springsRef.current;
    const anchor = computeMenuAnchor();
    if (anchor) targetAnchorRef.current = anchor;
    if (menuOpenRef.current && anchor) {
      st.x = anchor.x;
      st.vx = 0;
      st.y = anchor.y;
      st.vy = 0;
      st.vis = 1;
      st.vVis = 0;
      st.snapped = true;
    } else {
      st.vis = 0;
      st.vVis = 0;
      st.snapped = false;
    }
    applyFrame();
  }, [computeMenuAnchor, applyFrame]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) snapMenu();
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [snapMenu]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stage.getBoundingClientRect().width <= 0) return;
      const anchor = computeMenuAnchor();
      if (anchor) {
        targetAnchorRef.current = anchor;
        wakeRef.current();
      }
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [computeMenuAnchor]);

  useLayoutEffect(() => {
    menuOpenRef.current = menuOpen;
    const anchor = computeMenuAnchor();
    if (anchor) targetAnchorRef.current = anchor;
    if (reducedRef.current) {
      snapMenu();
    } else {
      wakeRef.current();
    }
  }, [menuOpen, mentions.length, draft, computeMenuAnchor, snapMenu]);

  // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const st = springsRef.current;
      const open = menuOpenRef.current;
      const anchor = targetAnchorRef.current;

      if (reducedRef.current) {
        snapMenu();
        lastTs = 0;
        return;
      }

      const visTarget = open ? 1 : 0;
      st.vVis += ((visTarget - st.vis) * MENU_VIS_K - st.vVis * MENU_VIS_DAMP) * dt;
      st.vis += st.vVis * dt;

      if (visTarget === 1 && !st.snapped) {
        st.x = anchor.x;
        st.vx = 0;
        st.y = anchor.y;
        st.vy = 0;
        st.snapped = true;
      } else {
        st.vx += ((anchor.x - st.x) * MENU_POS_K - st.vx * MENU_POS_DAMP) * dt;
        st.x += st.vx * dt;
        st.vy += ((anchor.y - st.y) * MENU_POS_K - st.vy * MENU_POS_DAMP) * dt;
        st.y += st.vy * dt;
      }

      if (visTarget === 0 && st.vis <= 0.015 && Math.abs(st.vVis) < 0.04) {
        st.vis = 0;
        st.vVis = 0;
        st.snapped = false;
      }

      const settled =
        Math.abs(visTarget - st.vis) < 0.002 &&
        Math.abs(st.vVis) < 0.005 &&
        Math.abs(anchor.x - st.x) < 0.05 &&
        Math.abs(st.vx) < 0.15 &&
        Math.abs(anchor.y - st.y) < 0.05 &&
        Math.abs(st.vy) < 0.15;

      if (settled) {
        st.vis = visTarget;
        st.vVis = 0;
        if (visTarget === 1) {
          st.x = anchor.x;
          st.vx = 0;
          st.y = anchor.y;
          st.vy = 0;
        } else {
          st.snapped = false;
        }
      }

      applyFrame();
      if (!settled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyFrame, snapMenu]);

  // Close open `@` menu when clicking outside the component
  useEffect(() => {
    if (!menuOpen && armedIndex === null) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (stageRef.current && !stageRef.current.contains(e.target as Node)) {
        setArmedIndex(null);
        setFocused(false);
        setDraft((prev) => (prev.trim() === "@" ? "" : prev));
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [menuOpen, armedIndex]);

  const insertMention = useCallback(
    (person: MentionPerson, focusAfter = true) => {
      setMentions((prev) => {
        if (prev.some((m) => m.id === person.id)) return prev;
        const next = [...prev, person];
        onMentionsChange?.(next);
        return next;
      });
      setDraft("");
      setArmedIndex(null);
      setHighlightIdx(0);
      setStatusMsg(`Mentioned ${person.name}`);
      if (focusAfter) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    },
    [onMentionsChange]
  );

  const removeMentionAt = useCallback(
    (idx: number) => {
      setMentions((prev) => {
        const target = prev[idx];
        if (!target) return prev;
        const next = prev.filter((_, i) => i !== idx);
        setStatusMsg(`Removed ${target.name}`);
        onMentionsChange?.(next);
        return next;
      });
      setArmedIndex(null);
    },
    [onMentionsChange]
  );

  const triggerAtMenu = useCallback(() => {
    if (disabled) return;
    setArmedIndex(null);
    if (!isTriggerActive && mentions.length < people.length) {
      setDraft((prev) => (prev.endsWith(" ") || prev === "" ? `${prev}@` : `${prev} @`));
      setHighlightIdx(0);
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [disabled, isTriggerActive, mentions.length, people.length]);

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;

      if (menuOpen) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setHighlightIdx((prev) => (prev + 1) % candidates.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setHighlightIdx((prev) => (prev - 1 + candidates.length) % candidates.length);
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          const chosen = candidates[safeHighlightIdx];
          if (chosen) insertMention(chosen, true);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setDraft("");
          return;
        }
      }

      // Two-stage Backspace arm-to-delete on trailing mention chip
      if (e.key === "Backspace" && draft === "" && mentions.length > 0) {
        e.preventDefault();
        const lastIdx = mentions.length - 1;
        if (armedIndex === lastIdx) {
          removeMentionAt(lastIdx);
        } else {
          setArmedIndex(lastIdx);
          setStatusMsg(`Press Backspace again to remove ${mentions[lastIdx].name}`);
        }
        return;
      }

      if (e.key === "Escape" && armedIndex !== null) {
        e.preventDefault();
        setArmedIndex(null);
      }
    },
    [
      disabled,
      menuOpen,
      candidates,
      safeHighlightIdx,
      insertMention,
      draft,
      mentions,
      armedIndex,
      removeMentionAt,
    ]
  );

  useImperativeHandle(
    ref,
    () => ({
      previewDraft: (nextDraft: string) => {
        setArmedIndex(null);
        setDraft(nextDraft);
        setHighlightIdx(0);
      },
      previewHighlight: (index: number) => {
        setHighlightIdx(index);
      },
      previewInsert: (personId: string) => {
        const found = people.find((p) => p.id === personId);
        if (found) insertMention(found, false);
      },
      previewArmLast: (armed: boolean) => {
        setMentions((prev) => {
          setArmedIndex(armed && prev.length > 0 ? prev.length - 1 : null);
          return prev;
        });
      },
      previewPopLast: () => {
        setMentions((prev) => {
          if (prev.length === 0) return prev;
          const next = prev.slice(0, -1);
          onMentionsChange?.(next);
          return next;
        });
        setArmedIndex(null);
      },
      reset: () => {
        setMentions([]);
        setDraft("");
        setArmedIndex(null);
        setHighlightIdx(0);
        setFocused(false);
        onMentionsChange?.([]);
      },
    }),
    [people, insertMention, onMentionsChange]
  );

  const renderMiniAvatar = (person: MentionPerson, sizePx: number) => {
    const showImg = Boolean(person.avatarUrl) && !failedImgs.has(person.id);
    return (
      <span
        style={{
          width: `${sizePx}px`,
          height: `${sizePx}px`,
          backgroundColor: person.fallbackBg ?? "#262626",
        }}
        className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-[8px] leading-none font-semibold text-[#FAFAFA] ring-1 ring-inset ring-black/[0.06] dark:ring-0"
      >
        {showImg ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={person.avatarUrl}
            alt=""
            draggable={false}
            decoding="async"
            onError={() =>
              setFailedImgs((prev) => {
                if (prev.has(person.id)) return prev;
                const next = new Set(prev);
                next.add(person.id);
                return next;
              })
            }
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <span aria-hidden="true">{person.initials}</span>
        )}
      </span>
    );
  };

  return (
    <div
      ref={stageRef}
      className={`relative flex h-full w-full max-w-[308px] items-center justify-center select-none ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {statusMsg}
      </span>

      {/* Centered composer + anchored menu wrapper: glides smoothly upward when `@` menu unfolds */}
      <div ref={liftRef} className="relative w-full">
        {/* Inline sentence composer */}
        <div
          ref={boxRef}
          onClick={() => {
            if (disabled) return;
            if (!isTriggerActive && draft === "" && mentions.length === 0) {
              triggerAtMenu();
            } else {
              inputRef.current?.focus();
            }
          }}
          className={`relative flex min-h-[42px] w-full cursor-text flex-wrap items-center gap-x-1.5 gap-y-1.5 rounded-[12px] bg-[#F4F4F4] px-3 py-2 text-[14px] leading-none tracking-[-0.01em] transition-[background-color,box-shadow] duration-150 dark:bg-[#1F1F1F] ${
            focused || menuOpen
              ? "ring-1 ring-inset ring-black/[0.14] dark:bg-[#242424] dark:ring-0"
              : "ring-1 ring-inset ring-black/[0.06] dark:ring-0"
          }`}
        >
        <span className="shrink-0 text-[13.5px] font-normal text-[#575757] dark:text-[#9A9A9A]">
          {prefix}
        </span>

        {mentions.map((person, idx) => {
          const isArmed = armedIndex === idx;
          return (
            <span
              key={person.id}
              style={
                reducedMotion
                  ? undefined
                  : {
                      animation: "ld-mention-chip-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both",
                    }
              }
              className={`inline-flex h-[24px] shrink-0 items-center gap-1.5 rounded-full pr-1.5 pl-[3px] text-[12px] leading-none font-medium transition-[background-color,color,box-shadow] duration-150 ${
                isArmed
                  ? "bg-[#FEE2E2] text-[#B91C1C] ring-1 ring-[#DC2626]/25 dark:bg-[#EF4444]/20 dark:text-[#FCA5A5] dark:ring-[#EF4444]/35"
                  : "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.06] dark:bg-[#2B2B2B] dark:text-[#FAFAFA] dark:ring-0"
              }`}
            >
              {renderMiniAvatar(person, 18)}
              <span>{person.name}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${person.name}`}
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  removeMentionAt(idx);
                }}
                className="inline-flex h-[15px] w-[15px] cursor-pointer items-center justify-center rounded-full text-current opacity-45 transition-[opacity,background-color] duration-150 hover:bg-black/[0.08] hover:opacity-100 dark:hover:bg-white/[0.12]"
              >
                <svg viewBox="0 0 12 12" className="h-[8.5px] w-[8.5px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                  <path d="M3 3 9 9M9 3 3 9" />
                </svg>
              </button>
            </span>
          );
        })}

        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={draft}
          role="combobox"
          aria-controls={listboxId}
          aria-expanded={menuOpen}
          aria-autocomplete="list"
          aria-label="Type @ to mention a collaborator"
          placeholder={mentions.length === 0 ? "@name" : ""}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setArmedIndex(null);
            setDraft(e.target.value);
          }}
          onKeyDown={handleInputKeyDown}
          className="min-w-[44px] flex-1 bg-transparent text-[13.5px] leading-none text-[#141414] outline-none placeholder:text-[#8A8A8A] dark:text-[#FAFAFA] dark:placeholder:text-[#666666]"
        />

        {/* Quick `@` trigger button when not currently filtering and people remain */}
        {!isTriggerActive && mentions.length < people.length ? (
          <button
            type="button"
            disabled={disabled}
            aria-label="Insert @mention"
            title="Mention collaborator (@)"
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              triggerAtMenu();
            }}
            className="inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[12.5px] leading-none font-medium text-[#6E6E6E] transition-[background-color,color,transform] duration-150 active:scale-[0.92] [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#8A8A8A] dark:[@media(hover:hover)]:hover:bg-white/[0.08] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
          >
            @
          </button>
        ) : null}
      </div>

      {/* Floating collaborator popover anchored directly beneath the active `@` cursor */}
      <div
        ref={menuRef}
        id={listboxId}
        role="listbox"
        aria-label="Collaborator suggestions"
        aria-hidden={!menuOpen}
        onPointerDown={(e) => {
          // Preserve input focus while clicking a suggestion row
          e.preventDefault();
        }}
        className="absolute top-0 left-0 z-30 w-[212px] overflow-hidden rounded-[13px] bg-[#FFFFFF] p-1 ring-1 ring-black/[0.06] shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)] dark:bg-[#222222] dark:ring-0 dark:shadow-none"
        style={{ opacity: 0, pointerEvents: "none" }}
      >
        <div className="relative flex flex-col gap-[2px]">
          {/* Continuous sliding row highlight pill */}
          {candidates.length > 0 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[32px] rounded-[9px] bg-black/[0.055] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-white/[0.085]"
              style={{
                transform: `translate(0px, ${safeHighlightIdx * ROW_STEP}px)`,
              }}
            />
          ) : null}

          {candidates.map((person, idx) => {
            const isHighlighted = idx === safeHighlightIdx;
            return (
              <button
                key={person.id}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isHighlighted}
                onPointerEnter={() => setHighlightIdx(idx)}
                onClick={() => insertMention(person, true)}
                className="relative z-10 flex h-[32px] w-full cursor-pointer items-center justify-between gap-2 rounded-[9px] px-2 text-left transition-transform duration-150 active:scale-[0.985]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="relative inline-flex shrink-0">
                    {renderMiniAvatar(person, 20)}
                    {person.online ? (
                      <span
                        aria-hidden="true"
                        className="absolute -right-[1px] -bottom-[1px] h-[6.5px] w-[6.5px] rounded-full bg-[#16A34A] ring-[1.5px] ring-[#FFFFFF] dark:bg-[#4ADE80] dark:ring-[#202020]"
                      />
                    ) : null}
                  </span>
                  <span
                    className={`truncate text-[12.5px] leading-none tracking-[-0.01em] transition-colors duration-150 ${
                      isHighlighted
                        ? "font-medium text-[#141414] dark:text-[#FAFAFA]"
                        : "font-normal text-[#383838] dark:text-[#D4D4D4]"
                    }`}
                  >
                    {person.name}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] leading-none text-[#767676] dark:text-[#848484]">
                  {person.role}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      </div>

      <style>{`
        @keyframes ld-mention-chip-in {
          from { opacity: 0; transform: scale(0.84) translate(-4px, 0px); }
          to { opacity: 1; transform: scale(1) translate(0px, 0px); }
        }
      `}</style>
    </div>
  );
});
