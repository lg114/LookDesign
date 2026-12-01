"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, FolderPlus, Trash2, X } from "lucide-react";
import type { Specimen } from "@/data/specimens";
import type { CollectionFolder } from "@/hooks/useCollections";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

interface CollectionsDialogProps {
  open: boolean;
  locale: Locale;
  specimens: Specimen[];
  folders: CollectionFolder[];
  savedMap: Record<string, string>;
  onClose: () => void;
  onCreateFolder: (name: string) => string | null;
  onRemoveSaved: (specimenId: string) => void;
  onOpenSpecimen: (specimen: Specimen) => void;
  buildCombinedSkillMarkdown: (items: Specimen[]) => string;
}

export function CollectionsDialog({
  open,
  locale,
  specimens,
  folders,
  savedMap,
  onClose,
  onCreateFolder,
  onRemoveSaved,
  onOpenSpecimen,
  buildCombinedSkillMarkdown,
}: CollectionsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string>("__all__");
  const [creating, setCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [exported, setExported] = useState(false);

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

  // Native cancel + Safari light-dismiss fallback (pointerdown + pointerup outside panel)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onClose();
    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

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

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [onClose]);

  const allSavedSpecimens = useMemo(
    () => specimens.filter((s) => Boolean(savedMap[s.id])),
    [specimens, savedMap]
  );

  const visibleItems = useMemo(() => {
    if (activeFolderId === "__all__") return allSavedSpecimens;
    return allSavedSpecimens.filter((s) => savedMap[s.id] === activeFolderId);
  }, [allSavedSpecimens, savedMap, activeFolderId]);

  const skillCount = useMemo(
    () => visibleItems.filter((s) => Boolean(s.skillMd)).length,
    [visibleItems]
  );

  const handleExport = async () => {
    const bundle = buildCombinedSkillMarkdown(visibleItems);
    if (!bundle) return;
    try {
      await navigator.clipboard.writeText(bundle);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = bundle;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = onCreateFolder(newFolderName);
    if (id) {
      setActiveFolderId(id);
      setNewFolderName("");
      setCreating(false);
    }
  };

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
          className="flex h-[80vh] w-[min(760px,90vw)] flex-col overflow-hidden rounded-[12px] border border-[var(--hairline-modal)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
        >
          {/* Header */}
          <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-white/10 px-5">
            <h1
              id="collections-dialog-title"
              className="text-[20px] font-semibold tracking-[-0.02em]"
            >
              {t.collections} ({allSavedSpecimens.length})
            </h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--ink-primary)] hover:border-white/30"
              >
                <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>{t.newFolder}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-white/10 text-[var(--ink-secondary)] hover:border-white/25 hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Folder Tabs + Inline Creator */}
          <div className="shrink-0 border-b border-white/10 px-5 py-3">
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveFolderId("__all__")}
                className={`shrink-0 rounded-[6px] px-2.5 py-1 text-[13px] transition-colors ${
                  activeFolderId === "__all__"
                    ? "bg-[var(--bg-elevated)] font-medium text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.allSaved} ({allSavedSpecimens.length})
              </button>
              {folders.map((folder) => {
                const count = allSavedSpecimens.filter(
                  (s) => savedMap[s.id] === folder.id
                ).length;
                const active = activeFolderId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setActiveFolderId(folder.id)}
                    className={`shrink-0 rounded-[6px] px-2.5 py-1 text-[13px] transition-colors ${
                      active
                        ? "bg-[var(--bg-elevated)] font-medium text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {folder.name} ({count})
                  </button>
                );
              })}
            </div>

            {creating ? (
              <form onSubmit={handleCreateSubmit} className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={t.folderNamePlaceholder}
                  autoFocus
                  className="h-8 flex-1 rounded-[6px] border border-white/15 bg-black px-3 text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]"
                />
                <button
                  type="submit"
                  className="h-8 rounded-[6px] bg-[var(--accent-cobalt-fill)] px-3 text-[13px] font-medium text-white"
                >
                  {t.create}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewFolderName("");
                  }}
                  className="h-8 rounded-[6px] border border-white/15 px-3 text-[13px] text-[var(--ink-secondary)]"
                >
                  {t.cancel}
                </button>
              </form>
            ) : null}
          </div>

          {/* Saved Grid with floating overlay scrollbar */}
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <div
              ref={gridScrollRef}
              className="overlay-scroll-native h-full overflow-y-auto overscroll-contain p-5"
            >
            {visibleItems.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="max-w-sm text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                  {t.emptyFolderHint}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {visibleItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-[8px] border border-[var(--hairline-card)] bg-[#0A0B0D]"
                  >
                    <div
                      className="w-full overflow-hidden border-b border-white/8"
                      style={{ aspectRatio: "16 / 10" }}
                    >
                      <SpecimenPreview
                        specimen={item}
                        playing={false}
                        controlledProgress={item.posterProgress}
                        compact
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div className="line-clamp-2 text-[13px] font-medium text-[var(--ink-primary)]">
                        {locale === "zh-CN" ? item.titleZh : item.titleEn}
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenSpecimen(item);
                          }}
                          className="rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-2.5 py-1 text-[12px] text-[var(--ink-primary)] hover:border-white/30"
                        >
                          {t.openDetail}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSaved(item.id)}
                          aria-label={t.remove}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-secondary)] hover:bg-white/10 hover:text-[var(--ink-primary)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
            <OverlayScrollbar scrollRef={gridScrollRef} insetY={8} />
          </div>

          {/* Footer: Combine Export Group Skills */}
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
            <span className="text-[13px] text-[var(--ink-secondary)]">
              {t.folderSkillCount(skillCount)}
            </span>
            <button
              type="button"
              disabled={skillCount === 0}
              onClick={handleExport}
              className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt-fill)] px-3.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
            >
              {exported ? (
                <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>{exported ? t.exportedGroupSkills : t.exportGroupSkills}</span>
            </button>
          </footer>
        </div>
      ) : null}
    </dialog>
  );
}
