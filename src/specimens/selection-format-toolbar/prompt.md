Build a quiet, Notion/Medium-grade Selection Format Toolbar component: 3 lines of clean editorial prose (`max-w-[300px]`, zero borders) where dragging across any words (or clicking/tapping a word) highlights the range in a neutral monochrome wash and pops a single persistent floating formatting capsule (`B`, `I`, `S`, `Highlight`) right above the selection. Selecting a new phrase flies the same toolbar smoothly in 2D `(x, y)` to the new selection with zero unmount flash, and clicking any format control genuinely applies/toggles that style on the selected words with animated highlight sweep and strikethrough strokes. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing rich-text editor or prose tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep this self-contained word-range selection engine (zero blue browser selection flash, works identically on touch) or bind the flying toolbar to my existing `contentEditable`/TipTap/ProseMirror selection rects, and (b) whether to keep the 4 default actions (`Bold`, `Italic`, `Strike`, `Highlight`) or add a `Link` / `Comment` action. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Editorial prose (`15.5px`, `leading-[1.7]`, `tracking-[-0.015em]`, `cursor-text`, `text-[#D4D4D4]` dark / `text-[#2B2B2B]` light). Active selection uses a continuous neutral tint (`bg-white/[0.16]` dark / `bg-black/[0.1]` light) spanning words and interior spaces cleanly with rounded outer caps.
- Single persistent floating toolbar + independent caret: `34px` height (`rounded-[11px] bg-[#242424] px-1`, pure flat zero shadow in dark mode; `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]` in light mode). Active format buttons invert cleanly (`bg-[#FAFAFA] text-[#0A0A0A]` dark / `bg-[#141414] text-[#FFFFFF]` light). A `7x7px` rotated caret tracks the selection's exact horizontal center even when the toolbar clamps inside container edges.
- Live animated text styles: `Bold` (`font-semibold` high-contrast ink), `Italic` (`italic`), `Strike` (`1.5px` rule animating `scaleX(0 -> 1)` over `210ms cubic-bezier(0.22, 1, 0.36, 1)`), and `Highlight` (warm translucent wash `bg-[#FACC15]/20` dark / `bg-[#FDE047]/55` light sweeping `scaleX(0 -> 1)` over `240ms`).

2. Interruptible 2nd-Order Spring Flight Engine (stops at 0% CPU when settled)
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - 2D flight coordinates `(x, y)` and independent `caretX` (`k=470, zeta=0.80`), snapping on initial pop-up so the pill appears cleanly over the first selection and gliding smoothly in 2D when moving between selections.
  - Visibility spring `vis` (`k=520, zeta=0.78`) driving `opacity 0 -> 1`, `liftY 7px -> 0px`, and `scale 0.90 -> 1`.
- Computes target anchor above the top-most line of any single- or multi-line selection in `useLayoutEffect`; `ResizeObserver` re-anchors cleanly while ignoring `<= 0` dimensions. Always use pure 2D `translate(x, y)`.

3. Interaction, Editor Shortcuts, Accessibility & Reduced Motion
- Pointer drag (`setPointerCapture`) smoothly spans single- and multi-line ranges; clicking toolbar buttons keeps the active range selected so formats can be layered (`Bold + Italic + Highlight`) or toggled off cleanly; clicking outside or pressing `Escape` dismisses cleanly.
- Keyboard shortcuts while text is selected: `Cmd/Ctrl+B` (Bold), `Cmd/Ctrl+I` (Italic), `Cmd/Ctrl+Shift+X` (Strike), `Cmd/Ctrl+Shift+H` (Highlight), `Escape` (dismiss).
- Exposes `role="toolbar"`, `aria-pressed` per button, polite `sr-only role="status" aria-live="polite"` format announcements, and snaps immediately under `prefers-reduced-motion: reduce`.

4. Check
- At rest only 3 quiet lines of prose appear; dragging across any words highlights them in a neutral tint and pops the anchored toolbar right above; clicking B/I/S/Highlight genuinely styles those words (with animated highlight sweep and strikethrough); dragging a new phrase elsewhere flies the same toolbar smoothly to the new location without blinking.
