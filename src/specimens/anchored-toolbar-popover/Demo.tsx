"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, Link2, RotateCcw, SlidersHorizontal, Users } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  AnchoredToolbarPopover,
  type ToolbarPopoverItem,
} from "./AnchoredToolbarPopover";

interface DemoNotification {
  id: string;
  title: string;
  meta: string;
  unread: boolean;
}

const COLLABORATORS = [
  { id: "maya", name: "Maya", badge: "M", bg: "#2B374B", ink: "#93C5FD" },
  { id: "kenji", name: "Kenji", badge: "K", bg: "#372D44", ink: "#D8B4FE" },
  { id: "sofia", name: "Sofia", badge: "S", bg: "#24392F", ink: "#86EFAC" },
] as const;

const ACTIVITIES = [
  { id: "act-1", author: "Maya", detail: "Refined header spacing", time: "2m" },
  { id: "act-2", author: "Kenji", detail: "Pushed production v2.4", time: "9m" },
] as const;

const INITIAL_NOTIFICATIONS: readonly DemoNotification[] = [
  { id: "n1", title: "Deploy #418 succeeded", meta: "Production · 4m", unread: true },
  { id: "n2", title: "Maya left feedback", meta: "Toolbar spec · 14m", unread: true },
  { id: "n3", title: "2 SVGs compressed", meta: "Assets · 1h", unread: true },
];

const BASE_STAGE_W = 264;
const BASE_STAGE_H = 196;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  const [openTab, setOpenTab] = useState<string | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<string>("maya");
  const [pingedPerson, setPingedPerson] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<DemoNotification[]>(() => [
    ...INITIAL_NOTIFICATIONS,
  ]);
  const [focusMode, setFocusMode] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const pingTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const prevInteractiveRef = useRef(interactive);

  const resetDemoState = useCallback(() => {
    if (pingTimerRef.current !== null) {
      window.clearTimeout(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setOpenTab(null);
    setSelectedPerson("maya");
    setPingedPerson(null);
    setNotifications([...INITIAL_NOTIFICATIONS]);
    setFocusMode(false);
    setAutoSync(true);
    setCopiedLink(false);
    setAnnouncement("");
  }, []);

  const syncScale = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const availW = Math.max(160, el.clientWidth - 20);
    const availH = Math.max(140, el.clientHeight - 16);
    const next = Math.min(1, availW / BASE_STAGE_W, availH / BASE_STAGE_H);
    const rounded = Math.round(next * 1000) / 1000;
    setScale((prev) => (Math.abs(prev - rounded) < 0.005 ? prev : rounded));
  }, []);

  useLayoutEffect(() => {
    syncScale();
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncScale]);

  useEffect(() => {
    return () => {
      if (pingTimerRef.current !== null) window.clearTimeout(pingTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      resetDemoState();
    }
  }, [interactive, resetDemoState]);

  // Autonomous choreography: open Live -> morph to Inbox -> clear unread -> morph to Controls -> toggle Focus -> close
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) resetDemoState();
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const schedule = (fn: () => void, ms: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (cancelled) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runCycle = () => {
      setOpenTab("live");
      schedule(() => {
        setOpenTab("inbox");
        schedule(() => {
          setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
          schedule(() => {
            setOpenTab("controls");
            schedule(() => {
              setFocusMode(true);
              schedule(() => {
                setOpenTab(null);
                schedule(() => {
                  resetDemoState();
                  schedule(runCycle, 650);
                }, 700);
              }, 1100);
            }, 1250);
          }, 1350);
        }, 1450);
      }, 2100);
    };

    schedule(runCycle, 620);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, resetDemoState]);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const activeCollab = COLLABORATORS.find((c) => c.id === selectedPerson) ?? COLLABORATORS[0];

  const items: readonly ToolbarPopoverItem[] = useMemo(
    () => [
      {
        id: "live",
        label: "Live collaborators",
        width: 234,
        icon: <Users className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />,
        badge: (
          <span
            aria-hidden="true"
            className={`absolute -top-[2px] -right-[2.5px] h-[5px] w-[5px] rounded-full transition-[opacity,transform,background-color] duration-200 ${
              focusMode
                ? "scale-0 opacity-0 bg-[#525252]"
                : "scale-100 opacity-100 bg-[#22C55E]"
            }`}
          />
        ),
        content: (
          <div className="flex flex-col gap-[8px]">
            <div className="flex items-center justify-between px-[2px]">
              <span className="text-[11px] leading-none font-medium tracking-[-0.01em] text-[#F5F5F5]">
                {pingedPerson ? `Pinged ${pingedPerson}` : "Active in Studio"}
              </span>
              <span className="text-[10px] leading-none font-medium text-[#4ADE80]">
                {focusMode ? "Muted" : "3 online"}
              </span>
            </div>

            <div className="flex items-center gap-[6px]">
              {COLLABORATORS.map((person) => {
                const selected = selectedPerson === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    disabled={!interactive}
                    onClick={() => {
                      stopAutoDemo();
                      setSelectedPerson(person.id);
                      setPingedPerson(person.name);
                      if (pingTimerRef.current !== null) window.clearTimeout(pingTimerRef.current);
                      pingTimerRef.current = window.setTimeout(() => {
                        pingTimerRef.current = null;
                        setPingedPerson(null);
                      }, 1300);
                    }}
                    className={`flex flex-1 items-center gap-[6px] rounded-[10px] px-[6px] py-[5px] text-left transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-white/70 ${
                      interactive ? "cursor-pointer active:scale-[0.97]" : "pointer-events-none"
                    } ${selected ? "bg-[#2A2A2A]" : "bg-[#222222] [@media(hover:hover)]:hover:bg-[#272727]"}`}
                  >
                    <span
                      aria-hidden="true"
                      className="relative inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full text-[9.5px] leading-none font-semibold"
                      style={{ backgroundColor: person.bg, color: person.ink }}
                    >
                      {person.badge}
                      <span
                        className={`absolute -right-[1px] -bottom-[1px] h-[5px] w-[5px] rounded-full ${
                          focusMode ? "bg-[#666666]" : "bg-[#22C55E]"
                        }`}
                      />
                    </span>
                    <span className="truncate text-[10.5px] leading-none font-medium text-[#E5E5E5]">
                      {person.name}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-[3px] rounded-[10px] bg-[#242424] p-[5px]">
              {ACTIVITIES.map((item) => {
                const isActive = item.author.toLowerCase() === activeCollab.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-[6px] rounded-[7px] px-[6px] py-[4px] transition-colors duration-150 ${
                      isActive ? "bg-white/[0.055]" : ""
                    }`}
                  >
                    <div className="min-w-0 truncate text-[10.5px] leading-[1.2] text-[#D4D4D4]">
                      <span className="font-medium text-[#FAFAFA]">{item.author}</span>
                      <span className="text-[#8E8E8E]"> · {item.detail}</span>
                    </div>
                    <span className="shrink-0 text-[9.5px] leading-none text-[#787878] tabular-nums">
                      {item.time}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ),
      },
      {
        id: "inbox",
        label: "Inbox notifications",
        ariaLabel: unreadCount > 0 ? `Inbox notifications (${unreadCount} unread)` : "Inbox notifications",
        width: 244,
        icon: <Bell className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />,
        badge: (
          <span
            data-testid="inbox-unread-badge"
            aria-hidden="true"
            className={`absolute -top-[4px] -right-[5.5px] inline-flex h-[13px] min-w-[13px] items-center justify-center rounded-full px-[3px] text-[8.5px] leading-none font-bold tabular-nums transition-[opacity,transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              unreadCount > 0 && !focusMode
                ? "scale-100 opacity-100 bg-[#FB5B7E] text-[#111111]"
                : unreadCount > 0 && focusMode
                  ? "scale-90 opacity-45 bg-[#525252] text-[#111111]"
                  : "scale-0 opacity-0"
            }`}
          >
            {unreadCount > 0 ? unreadCount : ""}
          </span>
        ),
        content: (
          <div className="flex flex-col gap-[7px]">
            <div className="flex items-center justify-between px-[2px]">
              <span className="text-[11px] leading-none font-medium tracking-[-0.01em] text-[#F5F5F5]">
                Inbox{unreadCount > 0 ? ` · ${unreadCount}` : ""}
              </span>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  disabled={!interactive}
                  onClick={() => {
                    stopAutoDemo();
                    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
                    setAnnouncement("All notifications marked read");
                  }}
                  className={`rounded-[6px] px-[5px] py-[2px] text-[10px] leading-none font-medium text-[#9E9E9E] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white/70 ${
                    interactive
                      ? "cursor-pointer [@media(hover:hover)]:hover:bg-white/[0.07] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                      : "pointer-events-none"
                  }`}
                >
                  Clear all
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!interactive}
                  onClick={() => {
                    stopAutoDemo();
                    setNotifications([...INITIAL_NOTIFICATIONS]);
                    setAnnouncement("Notifications restored");
                  }}
                  aria-label="Restore sample notifications"
                  className={`inline-flex items-center gap-[3px] rounded-[6px] px-[5px] py-[2px] text-[10px] leading-none font-medium text-[#8C8C8C] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white/70 ${
                    interactive
                      ? "cursor-pointer [@media(hover:hover)]:hover:bg-white/[0.07] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                      : "pointer-events-none"
                  }`}
                >
                  <RotateCcw className="h-[9.5px] w-[9.5px]" strokeWidth={2.2} aria-hidden="true" />
                  <span>Restore</span>
                </button>
              )}
            </div>

            {unreadCount === 0 ? (
              <div className="flex items-center justify-center gap-[6px] rounded-[10px] bg-[#242424] py-[14px] text-[11px] font-medium text-[#A3A3A3]">
                <Check className="h-[12.5px] w-[12.5px] text-[#4ADE80]" strokeWidth={2.4} aria-hidden="true" />
                <span>All caught up</span>
              </div>
            ) : (
              <div className="flex flex-col gap-[3px]">
                {notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!interactive}
                    onClick={() => {
                      stopAutoDemo();
                      setNotifications((prev) =>
                        prev.map((n) => (n.id === item.id ? { ...n, unread: !n.unread } : n))
                      );
                    }}
                    className={`flex w-full items-center justify-between gap-[8px] rounded-[9px] px-[8px] py-[6px] text-left transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-white/70 ${
                      interactive ? "cursor-pointer active:scale-[0.985]" : "pointer-events-none"
                    } ${
                      item.unread
                        ? "bg-[#242424] [@media(hover:hover)]:hover:bg-[#2B2B2B]"
                        : "bg-[#202020] opacity-55 [@media(hover:hover)]:hover:opacity-80"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-[7px]">
                      <span
                        aria-hidden="true"
                        className={`h-[5px] w-[5px] shrink-0 rounded-full transition-opacity duration-150 ${
                          item.unread ? "bg-[#FB5B7E] opacity-100" : "bg-[#666666] opacity-40"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] leading-[1.2] font-medium text-[#F2F2F2]">
                          {item.title}
                        </div>
                        <div className="mt-[2px] truncate text-[9.5px] leading-none text-[#858585]">
                          {item.meta}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ),
      },
      {
        id: "controls",
        label: "Workspace controls",
        width: 204,
        icon: (
          <SlidersHorizontal className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />
        ),
        content: (
          <div className="flex flex-col gap-[6px]">
            <div className="flex items-center justify-between px-[2px]">
              <span className="text-[11px] leading-none font-medium tracking-[-0.01em] text-[#F5F5F5]">
                Controls
              </span>
              <span className="rounded-[5px] bg-white/[0.06] px-[5px] py-[2px] text-[9px] leading-none font-medium text-[#8C8C8C]">
                ⌘K
              </span>
            </div>

            {[
              {
                id: "focus",
                label: "Focus mode",
                checked: focusMode,
                toggle: () => setFocusMode((v) => !v),
              },
              {
                id: "sync",
                label: "Auto-sync",
                checked: autoSync,
                toggle: () => setAutoSync((v) => !v),
              },
            ].map((row) => (
              <button
                key={row.id}
                type="button"
                role="switch"
                aria-checked={row.checked}
                disabled={!interactive}
                onClick={() => {
                  stopAutoDemo();
                  row.toggle();
                }}
                className={`flex w-full items-center justify-between rounded-[9px] bg-[#242424] px-[8px] py-[6px] text-left transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-white/70 ${
                  interactive
                    ? "cursor-pointer active:scale-[0.985] [@media(hover:hover)]:hover:bg-[#2B2B2B]"
                    : "pointer-events-none"
                }`}
              >
                <span className="text-[11px] leading-none font-medium text-[#EAEAEA]">
                  {row.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-[16px] w-[28px] shrink-0 items-center rounded-full transition-colors duration-200 ${
                    row.checked ? "bg-[#22C55E]" : "bg-[#3A3A3A]"
                  }`}
                >
                  <span
                    className={`h-[12px] w-[12px] rounded-full bg-[#FAFAFA] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      row.checked ? "translate-x-[14px]" : "translate-x-[2px]"
                    }`}
                  />
                </span>
              </button>
            ))}

            <button
              type="button"
              disabled={!interactive}
              onClick={() => {
                stopAutoDemo();
                setCopiedLink(true);
                setAnnouncement("Workspace link copied");
                if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
                copyTimerRef.current = window.setTimeout(() => {
                  copyTimerRef.current = null;
                  setCopiedLink(false);
                }, 1200);
              }}
              className={`flex w-full items-center justify-between rounded-[9px] bg-white/[0.045] px-[8px] py-[6px] text-left transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-white/70 ${
                interactive
                  ? "cursor-pointer active:scale-[0.985] [@media(hover:hover)]:hover:bg-white/[0.08]"
                  : "pointer-events-none"
              }`}
            >
              <span className="inline-flex items-center gap-[6px] text-[11px] leading-none font-medium text-[#D4D4D4]">
                {copiedLink ? (
                  <Check className="h-[11px] w-[11px] text-[#4ADE80]" strokeWidth={2.4} aria-hidden="true" />
                ) : (
                  <Link2 className="h-[11px] w-[11px] text-[#9A9A9A]" strokeWidth={2} aria-hidden="true" />
                )}
                <span className={copiedLink ? "text-[#4ADE80]" : undefined}>
                  {copiedLink ? "Link copied" : "Copy invite link"}
                </span>
              </span>
            </button>
          </div>
        ),
      },
    ],
    [
      activeCollab.id,
      autoSync,
      copiedLink,
      focusMode,
      interactive,
      notifications,
      pingedPerson,
      selectedPerson,
      stopAutoDemo,
      unreadCount,
    ]
  );

  const brand = useMemo(
    () => (
      <div className="flex min-w-0 items-center gap-[7px]">
        <span
          aria-hidden="true"
          className={`h-[6.5px] w-[6.5px] shrink-0 rounded-full transition-colors duration-200 ${
            focusMode ? "bg-[#525252]" : "bg-[#22C55E]"
          }`}
        />
        <span className="truncate text-[12px] leading-none font-medium tracking-[-0.015em] text-[#EDEDED]">
          Studio
        </span>
        <span className="rounded-[5px] bg-white/[0.06] px-[5px] py-[2px] text-[9.5px] leading-none font-medium text-[#8C8C8C] tabular-nums">
          v2.4
        </span>
      </div>
    ),
    [focusMode]
  );

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full items-start justify-center overflow-hidden px-2.5 pt-[11px] select-none"
    >
      <div
        className="origin-top"
        style={scale < 1 ? { transform: `scale(${scale})` } : undefined}
      >
        <AnchoredToolbarPopover
          items={items}
          brand={brand}
          openTab={openTab}
          onOpenTabChange={setOpenTab}
          announcement={announcement}
          disabled={!interactive}
          onInteract={stopAutoDemo}
        />
      </div>
    </div>
  );
}
