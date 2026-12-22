Build a minimal, borderless, Notion/Linear-style Inline Rename component that swaps cleanly between bare display text and an auto-selected editable input with exact `0px` layout shift, dynamic live-text width, quiet hover pencil + emerald save checkmark, `Escape` revert, and a coral shake rejection when submitting an empty title. Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing inline title inputs, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether edit mode activates on single `click` (default) or `doubleClick`, and (b) whether to keep the exact dark neutral + emerald save / soft coral error tokens (`#EAEAEA` idle, `#222222` editing, `#4ADE80` check, `#F87171` error) or bind to my theme tokens. Wait for my go-ahead.

1. Geometry & Zero-Shift Swap (zero static `will-change`, pure 2D `translate`)
- Outer container: `inline-grid items-center rounded-[10px] px-[11px] py-[5px] text-[18px] leading-[28px] font-medium tracking-[-0.02em]`.
- Exact-metric invisible measurer (`col-start-1 row-start-1 min-w-[2ch] whitespace-pre`) mirrors the active `draft || placeholder` while editing and saved `value` at rest, so the display `<button>` and `<input size={1}>` share identical font metrics, baseline, padding, and live width with literal `0px` shift.
- Resting state is bare text (`bg-transparent text-[#EAEAEA]`); hover blooms a faint neutral surface (`bg-white/[0.055]`); editing blooms `#222222` with `shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]` and refined text selection (`selection:bg-white/[0.22]`).
- Trailing pencil cue (`13px`) and post-save emerald checkmark (`14px`, `#4ADE80`, `pathLength={1}` stroke draw over `220ms`) float outside via `left-[calc(100%+7px)]` so text centering never shifts.

2. Interaction, Rejection & Save Physics
- Clicking (or double-clicking when `trigger="doubleClick"`) enters edit mode, focuses the input, and selects the full title automatically.
- `Enter` commits trimmed whitespace-normalized text:
  - Changed & non-empty: saves, exits cleanly, pulses the container softly (`scale 0.985 -> 1.01 -> 1`, `260ms`), and briefly draws the emerald checkmark (`1150ms`).
  - Empty / whitespace: rejects commit, keeps focus inside the input, shakes horizontally via WAAPI (`-5px / +4px / -2.5px / +1px / 0px`, `270ms`), tints the ring coral (`rgba(248,113,113,0.48)`), and fades in `Name can't be empty` below (`top-[calc(100%+8px)]`, `0px` reflow). Typing clears the error immediately.
- `Escape` reverts cleanly to the last saved value and returns focus to the display button; blurring an empty field safely restores the prior value without trapping the user.

3. Focus Safety, Accessibility & Reduced Motion
- Imperative preview handle (`startPreviewEdit`, `setPreviewDraft`, `triggerEmptyError`, `commitPreview`) renders selection and blinking caret visually without calling DOM `.focus()`, so auto-demos never steal focus from adjacent inputs.
- Exposes `aria-invalid`, `role="alert"` error message, descriptive button `aria-label`, polite `sr-only role="status" aria-live="polite"` announcements, and disables motion under `prefers-reduced-motion: reduce`.

4. Check
- Clicking `Launch Notes` swaps to edit mode with `0px` glyph movement and full selection; typing a longer title grows the capsule smoothly without clipping; `Enter` saves and briefly draws the trailing checkmark; `Escape` reverts; clearing text and pressing `Enter` shakes gently with coral ring and `Name can't be empty`.
