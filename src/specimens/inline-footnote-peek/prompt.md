Build an editorial Inline Footnote Peek: 3 prose lines (`max-w-[306px]`) w/ two superscript citations (`1`, `2`) that underline linked phrases and fly one persistent micro-card in 2D `(x,y)` while morphing `(w,h)` and caret. Imports: `react`; no external CSS/icons.

## 0. Setup
- Inspect stack (framework, styling, prose/popover tokens, reduced-motion). Confirm: light/dark tokens, 2 default notes vs `<FootnoteRef>`, phrase hover trigger.

## 1. Visuals & Tokens
- Prose (`15px/1.72 -0.015em`, L `#2C2C2C`/D `#D4D4D4`); active phrase brightens (`#111`/`#FFF`) w/ `1px` underline (`scaleX 0->1`, `200ms cubic-bezier(0.22,1,0.36,1)`).
- Badges: `16×16` circle (`-top-[5px] 9.5px` semibold tabular), idle `black/7.5 #575757`|`white/11 #BDBDBD`, active `s=1.12` `#141414/#FFF`|`#FAFAFA/#0A0A0A`.
- Persistent card (`r=13`) + `7×7` rotated caret: L `#FFF ring-black/6 shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)]`; D flat `#222222` (no shadow/ring). Mono `10px` idx, `11.5px` title/body, `10px` source. Swap slides `±6px->0` (`175ms`).

## 2. Physics & Behavior
- Hidden probes measure `(w,h)` (`>0` guard + `ResizeObserver`).
- Single rAF (`dt<=32ms`, 0% CPU rest, 2D `translate(x,y)`, zero static `will-change`):
  - Flight `(x,y,w,h,caretX)`: `k=440 ζ=0.80` (snaps first open, glides between notes, flips `above`/`below`, clamps caret `±16px`).
  - Visibility `vis`: `k=500 ζ=0.78` (`op 0->1`, `liftY ±7px->0`, `s 0.92->1`).
- A11y: `140ms` leave grace timer; click pins/unpins; outside click or `Escape` (ignoring inputs) dismisses; `aria-expanded`, `aria-pressed`, `role="tooltip"`, `sr-only` status, `prefers-reduced-motion` snaps. `ref`: `previewIndex`, `reset`.

## 3. Verify
- Hover `1` underlines & opens card; moving to `2` flies & morphs same card w/ zero flicker; click pins, `Escape`/outside dismisses in L/D.
