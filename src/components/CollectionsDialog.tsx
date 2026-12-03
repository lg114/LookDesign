"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Trash2, X } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

interface CollectionsDialogProps {
  open: boolean;
  locale: Locale;
  specimens: Specimen[];
  savedIds: string[];
  onClose: () => void;
  onRemoveSaved: (specimenId: string) => void;
  onOpenSpecimen: (specimen: Specimen) => void;
}

export function CollectionsDialog({
  open,
  locale,
  specimens,
  savedIds,
  onClose,
  onRemoveSaved,
  onOpenSpecimen,
}: CollectionsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);

  const t = MESSAGES[locale];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Native cancel + feature-detected light-dismiss fallback for browsers without closedby="any" (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onClose();
    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener("close", handleClose);
        dialog.removeEventListener("cancel", handleCancel);
      };
    }

    let pressedOutside = false;
    const outsidePanel = (e: PointerEvent) => {
      const panel = panelRef.current;
      if (!panel) return false;
      const r = panel.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutside = outsidePanel(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outsidePanel(e)) onClose();
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [onClose]);

  const savedSpecimens = useMemo(
    () => specimens.filter((s) => savedIds.includes(s.id)),
    [specimens, savedIds]
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="collections-dialog-title"
      className="look-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {open ? (
        <div
          ref={panelRef}
          className="flex h-[80vh] w-[min(780px,90vw)] flex-col overflow-hidden rounded-[14px] border border-[var(--hairline-modal)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
        >
          {/* Minimal Header — Title + Count + Close */}
          <header className="flex h-14 shrink-0 items-center justify-between px-6">
            <div className="flex items-baseline gap-2">
              <h1
                id="collections-dialog-title"
                className="text-[18px] font-medium tracking-[-0.015em]"
              >
                {t.collections}
              </h1>
              {savedSpecimens.length > 0 ? (
                <span className="font-mono text-[12px] text-[var(--ink-muted)] tabular-nums">
                  {savedSpecimens.length}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            </button>
          </header>

          {/* Flat Saved Grid */}
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <div
              ref={gridScrollRef}
              className="overlay-scroll-native h-full overflow-y-auto overscroll-contain p-6"
            >
              {savedSpecimens.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="max-w-sm text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                    {t.emptyCollectionsHint}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
                  {savedSpecimens.map((item) => (
                    <div key={item.id} className="group flex flex-col">
                      <div
                        onClick={() => {
                          onClose();
                          onOpenSpecimen(item);
                        }}
                        className="w-full cursor-pointer overflow-hidden rounded-[10px] border border-[var(--hairline-card)] bg-[var(--bg-void)] transition-colors group-hover:border-[var(--hairline-hover)]"
                        style={{ aspectRatio: "16 / 10" }}
                      >
                        <div inert className="pointer-events-none h-full w-full">
                          <SpecimenPreview
                            specimen={item}
                            playing={false}
                            compact
                          />
                        </div>
                      </div>
                      <div className="mt-2 flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenSpecimen(item);
                          }}
                          className="line-clamp-2 text-left text-[13px] leading-[1.4] font-medium text-[var(--ink-primary)] hover:opacity-80"
                        >
                          {locale === "zh-CN" ? item.titleZh : item.titleEn}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSaved(item.id)}
                          aria-label={t.removeSpecimen(
                            locale === "zh-CN" ? item.titleZh : item.titleEn
                          )}
                          title={t.remove}
                          className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--ink-muted)] opacity-70 transition-[color,opacity,transform] duration-150 ease-out hover:text-[var(--ink-primary)] hover:opacity-100 enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <OverlayScrollbar scrollRef={gridScrollRef} insetY={8} />
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
