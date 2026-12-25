Build a zero-chrome, flat Inline Diff Morph typography component running a punctuation-aware word-level LCS diff between `before` and `after`, morphing across `before`/`diff`/`after` via measured widths. Imports: `react`; no external CSS/icons/libs.

## 0. Setup
- Inspect stack (framework, styling, diff UI, reduced-motion). Confirm: L/D tokens, click-to-cycle vs controlled `mode`, custom `before`/`after`.

## 1. Visuals & Tokens
- Centered `<button type="button">` (`w=264 max-w-full min-h=60 16.5px/1.82 font-medium -0.02em`), zero chrome.
- Diff pills (`leading=1.32 px=4 py=1 r=5`):
  - L: ink `#141414`, muted `#333333`, rem `#B91C1C` / `rgba(220,38,38,0.10)` / strike `#DC2626`, add `#166534` / `rgba(22,163,74,0.11)`.
  - D: ink `#FAFAFA`, muted `#DCDCDC`, rem `#FCA5A5` / `rgba(248,113,113,0.13)` / strike `#F87171`, add `#86EFAC` / `rgba(74,222,128,0.13)`.
- Strike bar: `h=1.35px top=53% origin-left`, `scaleX(0->1)` `280ms`.

## 2. Physics & Behavior
- Tokenize `/[.,!?;:()\[\]"'—–-]+|[^\s.,!?;:()\[\]"'—–-]+/g`; DP LCS tags `"equal"`, `"remove"`, `"add"`.
- Measure non-equal widths via hidden probes (`useLayoutEffect` + `ResizeObserver` + `document.fonts.ready`, abort `<=0`).
- Trailing margin uses next *visible* token (`0.26em` neutral / `0.24em` diff / `0.08em` before punct after pill / `0px` hidden) — zero double spaces.
- Transitions: `320ms cubic-bezier(0.22,1,0.36,1)` width/pad/margin/transform (`s=0.88 y=1px` hidden), `260/190ms` op, `240ms` color.
- A11y/API: controlled (`mode`/`onModeChange`), `defaultMode`, `ref` (`setMode`, `nextMode`, `reset`), `aria-hidden`, `sr-only`, `prefers-reduced-motion` snaps.

## 3. Verify
- Click cycles `original->diff->revised->original` w/ zero double spaces, strike-collapse & green-to-neutral wash (L/D).
