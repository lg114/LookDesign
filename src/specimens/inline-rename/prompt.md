Build a flat, borderless Notion/Linear-style Inline Rename swapping bare text & an auto-selected input w/ `0px` shift, live width, hover pencil + emerald check, `Escape` revert, and coral shake on empty submit. Imports: `react`; no external CSS/icons.

## 0. Setup
- Inspect stack (framework, styling, inline inputs, theme, reduced-motion). Confirm: L/D tokens, `trigger` (`"click"`/`"doubleClick"`), controlled (`value`/`onSave`) vs `defaultValue`.

## 1. Visuals & Tokens
- Grid (`inline-grid items-center r=10 px=11 py=5 18px/28px font-medium -0.02em`): hidden measurer (`col-start-1 row-start-1 min-w-[2ch] whitespace-pre`) mirrors `draft||placeholder` editing and `value` idle (`0px` shift).
- L: idle `#171717` (`hover black/5 #111`), edit `#F2F2F2` + `inset 1px rgba(0,0,0,0.16)`, err `rgba(220,38,38,0.45)`, check `#16A34A`, err `#DC2626`.
- D: idle `#EAEAEA` (`hover white/5.5 #F5F5F5`), edit `#222222` + `inset 1px rgba(255,255,255,0.18)`, err `rgba(248,113,113,0.48)`, check `#4ADE80`, err `#FCA5A5`.
- Cues (`left:calc(100%+7px)`, `0px` reflow): `13px` pencil (`#8A8A8A`), `14px` check (`pathLength=1` `220ms`, `1150ms`). Error below (`top:calc(100%+8px)`).

## 2. Physics & Behavior
- Click/dblclick focuses & selects. `Enter` trims/normalizes spaces: changed non-empty saves, `onSave`, WAAPI pulse (`s 0.985->1.01->1`, `260ms`), draws check; empty keeps focus, WAAPI shake (`0/-5/+4/-2.5/+1/0px`, `270ms`), coral ring + `"Name can't be empty"` (typing clears). `Escape` reverts & refocuses; empty blur restores prior value.
- A11y/Preview: `aria-invalid`, `role="alert"`, `sr-only`, `prefers-reduced-motion` disables motion. `ref` (`setPreviewHover`, `startPreviewEdit`, `setPreviewDraft`, `triggerEmptyError`, `commitPreview`, `reset`) never steals focus.

## 3. Verify
- Click edits w/ `0px` shift + selection; typing grows; `Enter` saves w/ check; `Escape` reverts; empty shakes (L/D).
