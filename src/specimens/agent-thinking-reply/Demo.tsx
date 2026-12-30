"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  AgentThinkingReply,
  type AgentThinkingReplyHandle,
} from "./AgentThinkingReply";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const agentRef = useRef<AgentThinkingReplyHandle | null>(null);

  useEffect(() => {
    const handle = agentRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    let firstCycle = true;
    const timers: number[] = [];
    const at = (fn: () => void, ms: number) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const runCycle = () => {
      if (cancelled) return;
      if (document.hidden) {
        at(runCycle, 900);
        return;
      }
      const advance = !firstCycle;
      firstCycle = false;
      // 2.2s silent Newton thinking -> ~0.45s single-line word stream -> 2.7s calm rest -> next cycle
      agentRef.current?.startCycle(advance);
      at(runCycle, 5400);
    };

    at(runCycle, 260);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-agent-interactive]")) {
          stopAutoDemo();
        }
      }}
      onFocusCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-agent-interactive]")) {
          stopAutoDemo();
        }
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <AgentThinkingReply ref={agentRef} autoRun={false} disabled={!interactive} />
    </div>
  );
}
