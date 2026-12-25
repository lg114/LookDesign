Build an Anchored Toolbar Popover (`react` + Tailwind + `lucide-react`; zero external CSS) where toolbar triggers share one floating window blooming from the clicked trigger and springing its anchor offset, width, measured height, and `transform-origin` across tabs.

0. Setup
- Inspect stack, top-bar chrome, popover patterns, and reduced-motion utilities.
- Confirm: stage-anchored spring shell vs. native `popover="auto"` + CSS Anchor Positioning, plus `brand` and `items`.

1. Visuals & Tokens
- Props: `{ items, brand, openTab, defaultOpenTab, onOpenTabChange, announcement, disabled, onInteract, className }`.
- Toolbar (`h-[36px] w-[264px] max-w-full rounded-[14px] pr-[5px] pl-[11px]`): Light `#F3F3F3` / Dark `#0C0C0C`; `28x26px rounded-[9px]` triggers (`active:scale-[0.94]`, `#666`/`#9A9A9A` -> `#141414`/`#FAFAFA`) over sliding pill (`#E2E2E2`/`#242424`).
- Popover (`top: 42px`, `rounded-[15px] p-[10px] overflow-hidden`): Light `#FFFFFF` + `ring-1 ring-black/[0.06]` + `shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]`; Dark `#1C1C1C` + `shadow-[0_14px_32px_-6px_rgba(0,0,0,0.55)]`. Headings `#141414`/`#F5F5F5`, inner blocks `#F3F3F3`/`#242424`.

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, 0% CPU settled): `open` (`k=440, zeta=.84`; `scale .92->1`, `y -6px->0`, `op=clamp(open*1.35,0,1)`), `x,w,h` (`k=380, zeta=.84`; `h` via `ResizeObserver` `>0`; snap on fresh open, morph while open; `transformOrigin="${originX}px 0px"` clamped `[18,w-18]`), `pillX,pillW` (`k=420, zeta=.82`).
- Content swaps with `±7px` horizontal fade (`180ms cubic-bezier(.22,1,.36,1)`) when switching while open.
- A11y: `aria-expanded`/`aria-controls` (no `role="menu"`), `role="region"` + `inert`/`aria-hidden` closed, outside `pointerdown` & `Escape` dismiss (restores focus), `ArrowLeft`/`Right` nav, `sr-only role="status"`, snap on `prefers-reduced-motion`.

3. Verify
- Blooms from clicked trigger; switching tabs morphs position, size, and pill; outside click/`Escape` dismisses and restores focus.
