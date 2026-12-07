"use client";

import React from "react";
import { Check, ChevronDown, ChevronUp, Copy } from "lucide-react";

export function renderRichInline(text: string, allowBold = true): React.ReactNode {
  return text.split(allowBold ? /(\*\*[^*]+\*\*|`[^`]+`)/g : /(`[^`]+`)/g).map((part, i) => {
    if (allowBold && part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i} className="font-medium text-[var(--ink-primary)]">{renderRichInline(part.slice(2, -2), false)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={i} className="rounded bg-white/[0.08] px-1.5 py-[1px] font-mono text-[0.75rem] font-normal text-[var(--ink-primary)]">{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function renderHighlightNote(text: string): React.ReactNode {
  const m = text.match(/^([^:`：]{2,22}[：:])\s*(.*)$/);
  if (!m) return renderRichInline(text, false);
  return <><strong className="font-medium text-[var(--ink-primary)]">{m[1]}</strong>{m[1].endsWith(":") ? " " : ""}{renderRichInline(m[2], false)}</>;
}

function DocMarkdown({ content, mode }: { content: string; mode: "markdown" | "prompt" }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (mode === "markdown" && trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const start = i++;
      const code: string[] = [];
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      blocks.push(
        <div key={`c-${start}`} className="my-3.5 overflow-hidden rounded-[8px] bg-black/35 has-[>pre:focus-visible]:outline-2 has-[>pre:focus-visible]:outline-offset-[-2px] has-[>pre:focus-visible]:outline-[var(--accent-cobalt)]">
          {lang ? <div className="px-4 pt-3 pb-0.5 font-mono text-[0.75rem] uppercase tracking-wider text-[var(--ink-muted)]">{lang}</div> : null}
          <pre className="dark-scroller overflow-x-auto px-4 py-3 font-mono text-[0.75rem] leading-[1.65] text-[var(--ink-primary)] focus-visible:outline-none"><code>{code.join("\n")}</code></pre>
        </div>
      );
    } else if (mode === "markdown" && (trimmed.startsWith("# ") || trimmed.startsWith("## "))) {
      const h1 = trimmed.startsWith("# ");
      blocks.push(<div key={i} className={h1 ? "pt-1 text-[0.96875rem] font-medium tracking-[-0.01em] text-[var(--ink-primary)]" : "mt-6 text-[0.8125rem] font-medium tracking-[0.01em] text-[var(--ink-primary)] first:mt-0"}>{trimmed.slice(h1 ? 2 : 3)}</div>);
    } else if (mode === "prompt" && /^\d+\.\s+/.test(trimmed)) {
      blocks.push(<div key={i} className={`pt-2.5 text-[0.8125rem] font-medium first:pt-0 ${trimmed.startsWith("0.") ? "text-[var(--ink-primary)]" : "text-[var(--ink-body)]"}`}>{trimmed}</div>);
    } else if (trimmed.startsWith("- ")) {
      blocks.push(
        <div key={i} className="flex gap-2.5">
          <span aria-hidden="true" className="mt-[9px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35" />
          <span className="min-w-0 flex-1">{mode === "markdown" ? renderRichInline(trimmed.slice(2)) : trimmed.slice(2)}</span>
        </div>
      );
    } else {
      blocks.push(<p key={i}>{mode === "markdown" ? renderRichInline(trimmed) : trimmed}</p>);
    }
  }
  return <div className={`text-[0.8125rem] leading-[1.65] text-[var(--ink-secondary)] ${mode === "prompt" ? "space-y-1.5 select-text" : "space-y-2.5"}`}>{blocks}</div>;
}

export function SpecimenExportPanel({
  promptText,
  codeText,
  alignProtocol,
  copiedWhich,
  labels,
  onCopy,
}: {
  promptText?: string;
  codeText?: string;
  alignProtocol?: boolean;
  copiedWhich: "prompt" | "code" | null;
  labels: {
    badge?: string;
    promptSummary: string;
    codeSummary: string;
    copyPrompt: string;
    copiedPrompt: string;
    copyCode: string;
    copiedCode: string;
    previewPrompt: string;
    previewCode: string;
    hidePreview: string;
  };
  onCopy: (which: "prompt" | "code", text: string) => void;
}) {
  const [tab, setTab] = React.useState<"prompt" | "code">(promptText ? "prompt" : "code");
  const [expanded, setExpanded] = React.useState(false);

  const activeTab: "prompt" | "code" =
    tab === "prompt" && promptText ? "prompt" : codeText ? "code" : "prompt";
  const activeContent = activeTab === "prompt" ? promptText : codeText;
  const hasBoth = Boolean(promptText && codeText);
  const isCopied = copiedWhich === activeTab;

  if (!activeContent) return null;

  return (
    <section
      data-testid="specimen-export-panel"
      className="rounded-[14px] border border-white/[0.08] bg-white/[0.03] p-4"
    >
      {/* Unified Header: Compact Segmented Tab + Single High-Contrast Primary Copy CTA */}
      <div className="flex items-center justify-between gap-2.5">
        {hasBoth ? (
          <div
            role="tablist"
            aria-label="Export format"
            className="inline-flex items-center rounded-[8px] bg-white/[0.06] p-[2.5px]"
          >
            {(["prompt", "code"] as const).map((key) => {
              const selected = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(key)}
                  className={`cursor-pointer rounded-[6px] px-2.5 py-1 text-[0.75rem] font-medium transition-colors duration-150 ${
                    selected
                      ? "bg-white/[0.13] text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"
                  }`}
                >
                  {key === "prompt" ? "Prompt" : "Code"}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-[0.75rem] font-medium tracking-[0.04em] text-[var(--ink-primary)]">
            {activeTab === "prompt" ? "Prompt" : "Code"}
          </span>
        )}

        <button
          type="button"
          data-testid={activeTab === "prompt" ? "copy-prompt-btn" : "copy-code-btn"}
          onClick={() => onCopy(activeTab, activeContent)}
          className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-3 text-[0.75rem] font-semibold transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] ${
            isCopied
              ? "bg-[#22c55e] text-[#052e16]"
              : "bg-white text-[#0a0a0a] hover:bg-white/90"
          }`}
        >
          {isCopied ? (
            <Check className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          )}
          <span>
            {activeTab === "prompt"
              ? isCopied ? labels.copiedPrompt : labels.copyPrompt
              : isCopied ? labels.copiedCode : labels.copyCode}
          </span>
        </button>
      </div>

      {/* Concise Description + Subtle Align-First Indicator */}
      <div className="mt-3 flex flex-col gap-2">
        <p className="text-[0.78125rem] leading-[1.58] text-[var(--ink-secondary)]">
          {activeTab === "prompt" ? labels.promptSummary : labels.codeSummary}
        </p>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            data-testid={activeTab === "prompt" ? "expand-prompt-btn" : "expand-code-btn"}
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 font-sans text-[0.75rem] font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            <span>
              {expanded
                ? labels.hidePreview
                : activeTab === "prompt"
                  ? labels.previewPrompt
                  : labels.previewCode}
            </span>
            {expanded ? (
              <ChevronUp className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>

          {activeTab === "prompt" && alignProtocol && labels.badge ? (
            <span
              data-testid="prompt-align-badge"
              className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[var(--ink-muted)]"
            >
              <span aria-hidden="true" className="h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--accent-cobalt)]" />
              <span>{labels.badge}</span>
            </span>
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="mt-3.5 border-t border-white/[0.08] pt-3.5">
          {activeTab === "code" ? (
            <div className="overflow-hidden rounded-[10px] bg-black/45">
              <div className="px-3.5 pt-2.5 pb-0.5 font-mono text-[0.6875rem] uppercase tracking-wider text-[var(--ink-muted)]">
                tsx
              </div>
              <pre className="dark-scroller max-h-[360px] overflow-auto px-3.5 py-2.5 font-mono text-[0.725rem] leading-[1.6] text-[var(--ink-primary)] select-text focus-visible:outline-none">
                <code>{activeContent}</code>
              </pre>
            </div>
          ) : (
            <DocMarkdown content={activeContent} mode="prompt" />
          )}
        </div>
      ) : null}
    </section>
  );
}

export function SkillDocSection({
  kind,
  content,
  alignProtocol,
  copied,
  expanded,
  labels,
  onCopy,
  onToggleExpand,
}: {
  kind: "prompt" | "skill";
  content: string;
  alignProtocol?: boolean;
  copied: boolean;
  expanded: boolean;
  labels: {
    badge?: string;
    summary: string;
    steps?: readonly string[];
    copy: string;
    copied: string;
    expand: string;
    collapse: string;
  };
  onCopy: () => void;
  onToggleExpand: () => void;
}) {
  const isPrompt = kind === "prompt";
  return (
    <section
      data-testid={isPrompt ? "skill-prompt-block" : "skill-md-section"}
      className="rounded-[12px] border border-white/[0.07] bg-white/[0.03] p-4 transition-colors duration-150 hover:border-white/[0.11]"
    >
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-[0.75rem] font-medium tracking-[0.06em] text-[var(--ink-primary)]">{isPrompt ? "PROMPT" : "SKILL.md"}</span>
          {alignProtocol && labels.badge ? (
            <span data-testid="prompt-align-badge" className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-cobalt)]/[0.12] px-2 py-[2px] text-[0.6875rem] font-medium text-[var(--ink-body)]">
              <span aria-hidden="true" className="h-[4.5px] w-[4.5px] shrink-0 rounded-full bg-[var(--accent-cobalt)]" />
              <span>{labels.badge}</span>
            </span>
          ) : null}
        </div>
        <button
          type="button"
          data-testid={isPrompt ? "copy-prompt-btn" : "copy-skill-btn"}
          onClick={onCopy}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[7px] bg-white/[0.09] px-2.5 text-[0.75rem] font-medium text-[var(--ink-primary)] transition-[background-color,transform] duration-150 ease-out hover:bg-white/[0.15] enabled:active:scale-[0.96]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[var(--state-copied)]" strokeWidth={2} aria-hidden="true" /> : <Copy className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.75} aria-hidden="true" />}
          <span>{copied ? labels.copied : labels.copy}</span>
        </button>
      </div>

      <div data-testid={alignProtocol && labels.steps?.length ? "prompt-align-protocol" : undefined} className="space-y-2">
        <p className={`text-[0.78125rem] leading-[1.55] ${isPrompt ? "text-[var(--ink-secondary)]" : "text-[var(--ink-muted)]"}`}>{labels.summary}</p>
        {alignProtocol && labels.steps?.length ? (
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.71875rem] text-[var(--ink-muted)]">
            {labels.steps.map((step, idx) => (
              <li key={step} className="inline-flex items-center gap-1">
                {idx > 0 ? <span aria-hidden="true" className="text-white/25">→</span> : null}
                <span className="font-medium tabular-nums text-[var(--accent-cobalt)]">{String(idx + 1).padStart(2, "0")}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        ) : null}
      </div>

      {expanded ? (
        <div className="mt-3.5 border-t border-white/[0.07] pt-3.5">
          <DocMarkdown content={content} mode={isPrompt ? "prompt" : "markdown"} />
        </div>
      ) : null}

      <button
        type="button"
        data-testid={isPrompt ? "expand-prompt-btn" : "expand-skill-btn"}
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className="mt-3 inline-flex cursor-pointer items-center gap-1 font-sans text-[0.75rem] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
      >
        <span>{expanded ? labels.collapse : labels.expand}</span>
        {expanded ? <ChevronUp className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" /> : <ChevronDown className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />}
      </button>
    </section>
  );
}
