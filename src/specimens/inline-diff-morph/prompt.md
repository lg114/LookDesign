Build a minimalist, borderless, pure-flat dark Inline Diff Morph typography component for AI writing and editor revisions — nothing on screen except a single floating centered sentence. It computes a real word-level LCS diff between arbitrary `before` and `after` strings (punctuation-aware so unchanged anchor words stay rock-solid in place), and smoothly cycles between `original`, `diff`, and `revised` modes when clicked (or driven externally via props/ref) using intrinsic measured token widths so deleted words gently strike through and collapse to zero width without leaving double spaces while added words expand cleanly with a soft emerald highlight pill that washes back into neutral white ink. Zero external CSS, tab bars, icons, or diff libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing diff/revision or AI suggestion UI, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether clicking the sentence should cycle `"before" -> "diff" -> "after"` directly or drive `mode` externally from editor accept/reject actions, and (b) whether to bind custom copy via `before` / `after` props. Wait for my go-ahead.

1. Word-Level LCS Diff & Intrinsic-Width Token Morphing (zero double-space gaps)
- Tokenize both `before` and `after` into punctuation-aware word tokens (`[.,!?;:()\[\]"'—–-]+|[^\s.,!?;:()\[\]"'—–-]+`), compute a real LCS diff marking every token `"equal"`, `"remove"`, or `"add"`.
- Measure the exact natural pixel width of every `"remove"` and `"add"` token via hidden measurement probes (`useLayoutEffect` + `document.fonts.ready` + `ResizeObserver` on the root container), avoiding inaccurate `max-width: 999px` timing.
- Compute each token's trailing space from the next *visible* token in the current mode (`nextVisibleTok`) so collapsed deletions or additions never leave double spaces or awkward gaps before punctuation, while adding a subtle `0.08em` breathing gap when punctuation follows a highlighted diff pill.
- Keep `"equal"` tokens anchored smoothly in `#DCDCDC` (`#FAFAFA` in `revised`), smoothly transitioning `color` and trailing `margin`.
- Style `"remove"` tokens in `"diff"` mode with soft rose tint (`rgba(248, 113, 113, 0.13)`), `#FCA5A5` ink, and a left-to-right animated strikethrough line (`h-[1.35px] top-[53%] bg-[#F87171]`, `scaleX(0 -> 1)`), collapsing `width`, `padding`, `marginRight`, `opacity`, and `scale(0.88)` cleanly to zero in `"after"` mode.
- Style `"add"` tokens in `"diff"` mode with soft emerald tint (`rgba(74, 222, 128, 0.13)`) and `#86EFAC` ink, collapsing to zero width in `"before"` mode and gracefully washing the green tint off into pure `#FAFAFA` ink in `"after"` mode.
- Keep diff pills compact around the glyphs (`leading-[1.32] px-[4px] py-[1px] rounded-[5px]`) inside a roomy wrapped sentence button (`text-[16.5px] leading-[1.82] min-h-[60px]`) so consecutive rows never crowd or jump vertically; token transitions use `320ms cubic-bezier(0.22, 1, 0.36, 1)` (zero `will-change` sprawl or infinite CSS animations).

2. Zero-Chrome Click-to-Cycle & Accessibility
- Render no tab bars, pills, badges, or helper labels — make the sentence itself a native `<button type="button">` with a quiet `motion-safe:active:scale-[0.985]` press feel and `focus-visible` outline so clicking or pressing `Enter`/`Space` cycles `"before" -> "diff" -> "after" -> "before"`.
- Mark collapsed tokens `aria-hidden`, supply a clear `aria-label` describing the current view and text, announce transitions via `sr-only role="status" aria-live="polite"`, and snap immediately under `prefers-reduced-motion: reduce`.
- Expose controlled (`mode` / `onModeChange`) and uncontrolled (`defaultMode`) APIs plus imperative `ref` handle (`setMode`, `nextMode`, `reset`).

3. Check
- Nothing appears except the floating centered sentence; clicking cycles `original → diff → revised → original`, anchors unchanged words in place, draws strikethrough bars across deletions before smoothly collapsing them without leaving double-spaces or gaps before punctuation, expands additions cleanly with soft green tint, and washes accepted additions back into clean white text.
