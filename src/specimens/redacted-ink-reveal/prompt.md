Build a flat, borderless Redacted Ink Reveal typography component: inline classified tokens sit under micro-grain SVG ink bars wiping open along pointer entry direction via 2nd-order spring `clip-path`, with a leading wiper hairline, de-blurring text, master toggle pill, and `Escape` reseal. Imports: `react`, `lucide-react` (`Eye`, `EyeOff`); zero external CSS.

## 0. Setup
- Inspect stack (framework, styling, secret/spoiler UI, reduced-motion). Confirm before editing: light/dark tokens, `<RedactedSpan>` vs sentence + master toggle, click pins vs copies.

## 1. Visuals & Tokens
- Sentence (`w-[266px] max-w-full 15px/1.9 font-medium -0.015em`, L `#555555` / D `#B8B8B8`).
- Token (`r=6 px-[7px] py-[1px] mx-[3px] overflow-hidden`):
  - L: housing `#F3F3F3`, ink `#141414`, bar `#DCDCDC`, grain `#9E9E9E–#BFBFBF`, wiper `#141414`, pill `#EFEFEF/#555` (`hover #E2E2E2/#141414`).
  - D: housing `#1E1E1E`, ink `#FAFAFA`, bar `#2D2D2D`, grain `#474747–#636363`, wiper `#FAFAFA`, pill `#1E1E1E/#A8A8A8` (`hover #282828/#FAFAFA`).
- Shared `<pattern 8×8>` 4 grain dots (`op 0.55`); secret (`font-mono 13px` token, `font-semibold` date) sharpens `blur(2.4px)->0` & `op 0.15->1`; `1.5px` wiper tracks edge w/ `op=sin(r*PI)*0.95`.

## 2. Physics & Behavior
- Single rAF (`dt<=32ms`, 0% CPU at rest, `useLayoutEffect` init): spring `k=210, c=23` drives reveal `0..1`.
- Direction: compare `clientX` vs button midpoint — left wipes `inset(0 0 0 r% round 6px)`, right wipes `inset(0 r% 0 0 round 6px)`.
- A11y: mouse hover previews & reseals; click pins/unpins; `Escape` reseals all; `aria-pressed`, `sr-only` status, `prefers-reduced-motion` opacity swap only. `ref`: `setPreview`.

## 3. Verify
- Left/right hover wipes directionally w/ hairline; click pins; Reveal/Redact all & `Escape` cascade in Light/Dark.
