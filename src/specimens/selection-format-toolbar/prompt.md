Standalone Selection Format Toolbar (React only; zero external CSS/icons): prose where dragging/clicking words highlights the range and flies one persistent capsule (`B`, `I`, `S`, `Highlight`) in 2D.

## 0. Setup
Inspect stack, prose/editor setup, reduced-motion hooks. Confirm theme, self-contained word-range engine (recommended) vs. `contentEditable`/TipTap binding, and 4 actions vs. Link/Comment.

## 1. Visuals & Tokens
- **Prose**: max-w 300px, 15.5px/1.7 tracking -0.015em `touch-none cursor-text`, L `#2B2B2B`, D `#D4D4D4`. Selection wash: L 10% black, D 16% white across words & spaces with 4px outer caps.
- **Toolbar & caret**: persistent 34px `rounded-[11px] px-1 gap-[2px]` + 7px 45deg caret (`rounded-[1.5px]`). L: `#FFF ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]`. D: flat `#242424`.
- **Buttons (28x26px `rounded-[7px]`)**: active inverted (L `#141414`/`#FFF`, D `#FAFAFA`/`#0A0A0A`); idle L `#575757` hover 6% black, D `#B5B5B5` hover 9% white, active scale .92.
- **Styles**: Bold (semibold `#111`/`#FFF`), Italic, Strike (1.5px `scaleX(0->1)` 210ms), Highlight (L `#FDE047/65` `#141414`, D `#FACC15/[0.22]` `#FEF9C3`, `scaleX(0->1)` 240ms, `cubic-bezier(.22,1,.36,1)`).

## 2. Physics & Behavior
- **Springs** (1 rAF, dt<=32ms, 0% idle CPU, 2D only, zero static `will-change`): (x,y) + caretX (k=470, zeta=0.80; snaps first pop, glides on re-select); vis (k=520, zeta=0.78, opacity 0->1, liftY +/-7->0px, scale 0.9->1).
- **Anchoring**: above top-most line (flips below if <barH+10), clamped 4px in stage, caret 13px in bar; `ResizeObserver` guards `<=0`.
- **Controls & A11y**: `setPointerCapture` drag (dx+dy*4.5); toolbar clicks keep selection; outside click/Escape dismiss; Cmd/Ctrl+B/I, Cmd/Ctrl+Shift+X/H; `role="toolbar"`, `aria-pressed`, sr-only status, `prefers-reduced-motion` snaps.

## 3. Verify
Drag highlights words and pops anchored toolbar; B/I/S/Highlight toggle animated styles; re-selecting flies the toolbar in 2D with zero blink.
