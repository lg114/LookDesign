Build an editorial, Figma/Linear-grade Avatar Stack Spread component: 5 overlapping `44x44px` circular collaborator portrait avatars (supporting full-bleed `avatarUrl` photos with clean initials fallback) plus a `+3` overflow circle with card-matched cutout rings (`2.5px`). Hovering or focusing smoothly fans the entire stack apart like an elastic accordion, lifts the active avatar with Gaussian neighbor wave and subtle focal depth, glides a single persistent nameplate pill (with an independently tracking anchor caret) horizontally while morphing its width to fit each collaborator's name and live activity, and supports click-to-follow with a sonar pulse ring. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing avatar/presence tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind `avatarUrl` to my existing user photos with initials fallback or use initials-only studio discs, and (b) whether clicking an avatar should toggle Figma-style "Follow" mode (accent ring + sonar ripple + `Following Name` pill) or fire a custom `onSelect` callback. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Row items: `44x44px` circular discs (`rounded-full`, full-bleed `object-cover` portrait photo when `avatarUrl` is provided with graceful initials fallback on error/omission, subtle inner hairline `ring-1 ring-inset ring-white/[0.08]`, `2.5px` cutout ring matching the card surface `#141414` dark / `#FFFFFF` light). Online collaborators show a `10x10px` bottom-right emerald dot (`#4ADE80` dark / `#16A34A` light) with a `2px` cutout ring. Trailing `+N` counter uses flat neutral `#242424` (`#EBEBEB` light) with tabular numerals.
- Accordion spacing & Gaussian wave: resting overlap step `31px` (`-13px` overlap); expanded spread step up to `50px` (clamped fluidly via `ResizeObserver`, ignoring `<= 0` readings). Active avatar elevates `y = -7px`, `scale = 1.14`, `zIndex = 25`; immediate neighbors (`±1`) subtly rise `y = -2px`, `scale = 1.02` and part outward `±5px`; distant avatars step back gently (`scale = 0.96`, `opacity = 0.75`) for focal clarity.
- Single shared nameplate pill + independent caret: `30px` height (`rounded-full bg-[#242424] px-3`, pure flat zero shadow in dark mode; `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]` in light mode). Displays `[dot] Name · Activity` (or `Following Name` when followed, or `Kai, Nina, Leo · Viewing` on `+3`), sliding directionally `±6px -> 0px` (`165ms cubic-bezier(0.22, 1, 0.36, 1)`) when switching members. A `7x7px` rotated caret tracks the hovered avatar's exact center even when the pill clamps near card edges.

2. Interruptible 2nd-Order Spring Engine (stops at 0% CPU when settled)
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - Coupled accordion spread spring (`k=310, zeta=0.74`) interpolating row step smoothly from `31px -> 50px`.
  - Per-avatar `(x, y, scale)` springs (`k=430, zeta=0.76`) plus press recoil impulse (`scale 0.94, v = -1.8`).
  - Shared pill horizontal center `tipX`, independent caret center `caretX`, and measured intrinsic width `tipW` (`k=460, zeta=0.82`), snapping cleanly on first entrance so the pill never flies in from `x = 0`.
  - Tooltip visibility `tipP` (`k=500, zeta=0.80`) animating `opacity 0 -> 1`, `translateY 7px -> 0px`, `scale 0.90 -> 1`.
- Synchronize active-index ref and tooltip width measurement in `useLayoutEffect` so position, width, and text slide launch on the exact same frame. Always use pure 2D `translate(x, y)` and `"none"` at identity.

3. Interaction, Follow Mode, Touch, Accessibility & Reduced Motion
- Interactive hover zone covers both the pill and avatar rail so moving cursor upward never collapses accidentally; pointer leave retracts smoothly.
- Clicking any collaborator toggles Follow mode: wraps the avatar in a `2px` cutout + `2px` accent ring, launches a single `540ms` sonar ripple (`scale 1 -> 1.42`, `opacity 0.8 -> 0`), and morphs the pill to `Following <Name>`. On touch devices, first tap inspects and second tap toggles Follow; tapping outside dismisses.
- Full keyboard support: `ArrowLeft` / `ArrowRight` / `Home` / `End` moves focus across avatars while gliding the shared pill, `Enter`/`Space` toggles Follow, `Escape` collapses. Exposes polite `sr-only role="status" aria-live="polite"` announcements, `aria-pressed`, and snaps immediately under `prefers-reduced-motion: reduce`.

4. Check
- At rest the 5 portrait avatars + `+3` circle sit as a tight, cleanly cut-out stack; hovering fans the row out like an elastic accordion with Gaussian wave lift while one shared pill and its caret glide seamlessly across members and resize to each name; clicking triggers a crisp follow ring and sonar ripple; narrow containers clamp spacing and pill edges cleanly with zero clipping.
