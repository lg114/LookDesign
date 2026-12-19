"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  Link2,
  Monitor,
  Moon,
  Palette,
  Sun,
} from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  DrillDownCommandPalette,
  type CommandPaletteItem,
  type DrillDownCommandPaletteHandle,
} from "./DrillDownCommandPalette";

type DemoTheme = "dark" | "light" | "system";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const paletteRef = useRef<DrillDownCommandPaletteHandle | null>(null);
  const [selectedTheme, setSelectedTheme] = useState<DemoTheme>("dark");

  const items = useMemo<readonly CommandPaletteItem[]>(
    () => [
      {
        id: "new-note",
        label: "New Note",
        icon: <FilePlus2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
        shortcut: "N",
        keywords: ["create", "doc"],
      },
      {
        id: "export",
        label: "Export As",
        icon: <Download className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
        keywords: ["download", "pdf", "markdown"],
        children: [
          {
            id: "export-pdf",
            label: "PDF Document",
            icon: <FileText className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
            hint: ".pdf",
          },
          {
            id: "export-md",
            label: "Markdown",
            icon: <FileCode2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
            hint: ".md",
          },
        ],
      },
      {
        id: "theme",
        label: "Theme",
        icon: <Palette className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
        keywords: ["appearance", "dark", "light"],
        children: [
          {
            id: "theme-dark",
            label: "Carbon Dark",
            icon: <Moon className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
            active: selectedTheme === "dark",
            onSelect: () => setSelectedTheme("dark"),
          },
          {
            id: "theme-light",
            label: "Paper Light",
            icon: <Sun className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
            active: selectedTheme === "light",
            onSelect: () => setSelectedTheme("light"),
          },
          {
            id: "theme-system",
            label: "System Auto",
            icon: <Monitor className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
            active: selectedTheme === "system",
            onSelect: () => setSelectedTheme("system"),
          },
        ],
      },
      {
        id: "copy-link",
        label: "Copy Link",
        icon: <Link2 className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />,
        shortcut: "⌘C",
        keywords: ["share", "url"],
      },
    ],
    [selectedTheme]
  );

  // Autonomous showcase: spring highlight glide -> drill into Export As (shrinks) -> pop back -> Theme (3 items) -> back
  useEffect(() => {
    const handle = paletteRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.reset();
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const wait = (ms: number, fn: () => void) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const runCycle = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
      if (cancelled) return;
      if (document.hidden) {
        wait(900, runCycle);
        return;
      }

      wait(500, () => {
        paletteRef.current?.setActiveIndex(1); // Highlight Export As
        wait(560, () => {
          paletteRef.current?.drillInto("export"); // Push -> shrink to 2 rows
          wait(1050, () => {
            paletteRef.current?.setActiveIndex(1); // Glide highlight to Markdown
            wait(800, () => {
              paletteRef.current?.goBack(); // Pop -> restore 4 rows
              wait(680, () => {
                paletteRef.current?.setActiveIndex(2); // Highlight Theme
                wait(520, () => {
                  paletteRef.current?.drillInto("theme"); // Push -> 3 rows
                  wait(1050, () => {
                    paletteRef.current?.setActiveIndex(1);
                    wait(750, () => {
                      paletteRef.current?.goBack(); // Pop -> back to root
                      wait(580, () => {
                        paletteRef.current?.setActiveIndex(0);
                        wait(1200, runCycle);
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });
    };

    runCycle();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <DrillDownCommandPalette ref={paletteRef} items={items} disabled={!interactive} />
    </div>
  );
}
