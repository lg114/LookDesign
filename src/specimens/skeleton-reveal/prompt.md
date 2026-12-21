Build a minimal, borderless, pure-flat dark Skeleton Reveal card component featuring zero layout shift (CSS Grid overlap), a restrained low-contrast shimmer sweep that stops cleanly once loaded, and a staggered top-to-bottom soft-focus content reveal. Clicking anywhere on the card replays the full loading-to-content hand-off. Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing skeleton or loading placeholders, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which existing card/list layout to wrap with this zero-CLS grid overlap pattern, and (b) whether to keep the exact dark neutral tokens (`#1C1C1C` card / `#262626` skeleton bar / `rgba(255,255,255,0.065)` sheen) or bind to my theme tokens. Wait for my go-ahead.

1. Zero-CLS Grid Overlap & Exact Row Pairing
- Render the container as a single-cell CSS `grid` (`w-[262px] max-w-full rounded-[18px] bg-[#1C1C1C] p-[16px]`) where both the real content layer and the skeleton layer occupy `col-start-1 row-start-1`.
- Keep the real content always mounted in layout flow (switching only `opacity`, `transform`, and `filter` with `aria-hidden` while loading) so card height never shifts between loading and loaded states—zero `ResizeObserver` or height measurements required.
- Pair every skeleton placeholder directly to its real slot height:
  - Avatar: `34x34px` rounded-full circle.
  - Title row: `18px` line wrapper containing an `11px`-tall bar (`w-[108px] max-w-[78%]`).
  - Meta row: `15px` line wrapper (`mt-[2px]`) containing a `9px`-tall bar (`w-[84px] max-w-[60%]`).
  - Body lines: `18px` line wrappers (`mt-[14px]`, `gap-[6px]`) containing `10px`-tall bars (`92%`, `76%`, `84%` cycling).

2. Restrained Shimmer & Staggered Soft-Focus Reveal
- While loading, run a single subtle GPU sheen gradient (`rgba(255,255,255,0) -> 0.065 -> 0`) translating `-110% -> +110%` over `1550ms cubic-bezier(0.4, 0, 0.2, 1)` with subtle per-row stagger delays (`0ms / 40ms / 75ms / 110ms + i*45ms`). Turn `animation: none` as soon as loading completes so idle cards consume 0% GPU.
- On `loading -> ready`:
  - Skeleton layer fades smoothly out (`opacity 260ms ease-out`).
  - Content elements reveal top-to-bottom (`0ms`, `45ms`, `85ms`, `125ms + i*45ms`) from `opacity: 0, translate3d(0, 4px, 0), blur(2px)` to `opacity: 1, translate3d(0, 0, 0), blur(0px)` over `340ms–380ms cubic-bezier(0.22, 1, 0.36, 1)` (fold delays into each `transition` shorthand—never mix shorthand `transition` with `transitionDelay`).

3. API, Accessibility & Reduced Motion
- Support both controlled `loading` prop and uncontrolled click-to-replay (`loadDurationMs = 1350`), plus imperative `replay()` / `setLoading()` handle.
- Set `aria-busy={isLoading}`, hide the skeleton layer from assistive tech (`aria-hidden="true"`), announce transitions via `sr-only role="status" aria-live="polite"`, and disable shimmer, blur, translate, and stagger under `prefers-reduced-motion: reduce`.

4. Check
- Measure card height before, during, and after clicking to replay—it stays identical down to the sub-pixel; shimmer is soft and stops immediately once loaded; elements settle cleanly top-to-bottom with zero flash or jump.
