"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Bell, SlidersHorizontal, Users } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  AnchoredToolbarPopover,
  type ToolbarPopoverItem,
} from "./AnchoredToolbarPopover";

const TEAM = [
  { id: "maya", name: "Maya", initial: "M", avatarClass: "bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[#2B374B] dark:text-[#93C5FD]" },
  { id: "kenji", name: "Kenji", initial: "K", avatarClass: "bg-[#F3E8FF] text-[#7E22CE] dark:bg-[#372D44] dark:text-[#D8B4FE]" },
  { id: "sofia", name: "Sofia", initial: "S", avatarClass: "bg-[#DCFCE7] text-[#15803D] dark:bg-[#24392F] dark:text-[#86EFAC]" },
] as const;

const INBOX = [
  { id: "m1", title: "Deploy #418 succeeded", time: "4m" },
  { id: "m2", title: "Maya commented on header", time: "14m" },
] as const;

const BASE_STAGE_W = 258;
const BASE_STAGE_H = 190;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  const [openTab, setOpenTab] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const prevInteractiveRef = useRef(interactive);

  const resetDemoState = useCallback(() => {
    setOpenTab(null);
    setFocusMode(false);
    setAutoSync(true);
  }, []);

  const syncScale = useCallback(() => {
    const el = stageRef.current;
    if (!el || el.clientWidth <= 0 || el.clientHeight <= 0) return;
    const availW = Math.max(160, el.clientWidth - 20);
    const availH = Math.max(140, el.clientHeight - 20);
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
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      resetDemoState();
    }
  }, [interactive, resetDemoState]);

  // Showcase tour: open Team -> morph to Inbox (wider + taller) -> morph to Settings (narrower) -> close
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
      setOpenTab("team");
      schedule(() => {
        setOpenTab("inbox");
        schedule(() => {
          setOpenTab("settings");
          schedule(() => {
            setOpenTab(null);
            schedule(runCycle, 1200);
          }, 1500);
        }, 1650);
      }, 1500);
    };

    schedule(runCycle, 650);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, resetDemoState]);

  const items: readonly ToolbarPopoverItem[] = useMemo(
    () => [
      {
        id: "team",
        label: "Team",
        width: 214,
        icon: <Users className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />,
        content: (
          <div className="flex flex-col gap-[7px]">
            <div className="px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]">Team</div>
            <div className="flex items-center gap-[5px]">
              {TEAM.map((person) => (
                <div
                  key={person.id}
                  className="flex flex-1 items-center gap-[5px] rounded-[9px] bg-[#F3F3F3] px-[6px] py-[5px] dark:bg-[#242424]"
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[9px] leading-none font-semibold ${person.avatarClass}`}
                  >
                    {person.initial}
                  </span>
                  <span className="truncate text-[10.5px] leading-none font-medium text-[#262626] dark:text-[#DEDEDE]">
                    {person.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ),
      },
      {
        id: "inbox",
        label: "Inbox",
        width: 238,
        icon: <Bell className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />,
        content: (
          <div className="flex flex-col gap-[7px]">
            <div className="px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]">
              Inbox
            </div>
            <div className="flex flex-col gap-[4px]">
              {INBOX.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-[8px] rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] dark:bg-[#242424]"
                >
                  <span className="truncate text-[11px] leading-[1.2] font-medium text-[#1F1F1F] dark:text-[#EAEAEA]">
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[9.5px] leading-none text-[#737373] tabular-nums dark:text-[#808080]">
                    {item.time}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ),
      },
      {
        id: "settings",
        label: "Settings",
        width: 192,
        icon: (
          <SlidersHorizontal className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />
        ),
        content: (
          <div className="flex flex-col gap-[6px]">
            <div className="px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]">
              Settings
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
                className={`flex w-full items-center justify-between rounded-[9px] bg-[#F3F3F3] px-[8px] py-[6px] text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-black/35 dark:bg-[#242424] dark:focus-visible:outline-white/70 ${
                  interactive
                    ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#EAEAEA] dark:[@media(hover:hover)]:hover:bg-[#2B2B2B]"
                    : "pointer-events-none"
                }`}
              >
                <span className="text-[11px] leading-none font-medium text-[#1F1F1F] dark:text-[#EAEAEA]">
                  {row.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-[15px] w-[26px] shrink-0 items-center rounded-full transition-colors duration-200 ${
                    row.checked ? "bg-[#16A34A] dark:bg-[#22C55E]" : "bg-[#D4D4D4] dark:bg-[#3A3A3A]"
                  }`}
                >
                  <span
                    className={`h-[11px] w-[11px] rounded-full bg-[#FFFFFF] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-[#FAFAFA] ${
                      row.checked ? "translate-x-[13px]" : "translate-x-[2px]"
                    }`}
                  />
                </span>
              </button>
            ))}
          </div>
        ),
      },
    ],
    [autoSync, focusMode, interactive, stopAutoDemo]
  );

  const brand = useMemo(
    () => (
      <span className="truncate text-[12px] leading-none font-medium tracking-[-0.015em] text-[#141414] dark:text-[#EDEDED]">
        Workspace
      </span>
    ),
    []
  );

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full items-start justify-center overflow-hidden px-2.5 pt-[36px] select-none"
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
          disabled={!interactive}
          onInteract={stopAutoDemo}
        />
      </div>
    </div>
  );
}
