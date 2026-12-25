"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  DEFAULT_MENTION_PEOPLE,
  InlineMentionAutocomplete,
  type InlineMentionAutocompleteHandle,
  type MentionPerson,
} from "./InlineMentionAutocomplete";

const DEMO_PEOPLE: MentionPerson[] = DEFAULT_MENTION_PEOPLE.map((p) => ({
  ...p,
  avatarUrl: `/avatars/${p.id}.jpg`,
}));

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const mentionRef = useRef<InlineMentionAutocompleteHandle | null>(null);

  useEffect(() => {
    const handle = mentionRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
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

      // Open @ menu -> glide to Sora -> insert chip -> filter @a -> insert Ava -> 2-step arm & pop -> reset
      at(() => mentionRef.current?.previewDraft("@"), 280);
      at(() => mentionRef.current?.previewHighlight(1), 880);
      at(() => mentionRef.current?.previewHighlight(2), 1320);
      at(() => mentionRef.current?.previewInsert("sora"), 1920);
      at(() => mentionRef.current?.previewDraft("@a"), 2720);
      at(() => mentionRef.current?.previewInsert("ava"), 3520);
      at(() => mentionRef.current?.previewArmLast(true), 4420);
      at(() => mentionRef.current?.previewPopLast(), 5120);
      at(() => mentionRef.current?.reset(), 6120);
      at(runCycle, 7050);
    };

    at(runCycle, 550);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none"
    >
      <InlineMentionAutocomplete
        ref={mentionRef}
        people={DEMO_PEOPLE}
        disabled={!interactive}
      />
    </div>
  );
}
