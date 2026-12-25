Build a Word Roll typography component (`react` only, zero external CSS): anchored phrase with a vertically feathered roller window, spring-eased vertical word swap (separated transform overshoot + monotonic opacity/blur fade), and adaptive measured slot width.

0. Setup
- Inspect stack (framework, fonts, headline copy, reduced-motion); confirm `prefix`/`words`/`suffix` copy and auto-cycle (`intervalMs=2200`) vs click-to-advance before editing.

1. Visuals & Tokens
- Flex row (`inline-flex items-center whitespace-nowrap`, `20px leading-[1.35] -0.02em`, `rounded-[14px] px-3 py-2`).
- Prefix (`mr-[0.26em]`) / suffix: `#858585→#969696` dark / `#737373→#555` light. Active word: font-medium `#FAFAFA` / `#141414`.
- Slot: `h-[1.9em] overflow-hidden`, vertical feather `mask-image: linear-gradient(to bottom, transparent 0%, #000 16%, #000 84%, transparent 100%)` (`+ -webkit-`); outer `<button>` stays unmasked for `focus-visible`.
- Adaptive width: mirror spans measured via `useLayoutEffect`, `ResizeObserver` (ignoring `w<=0`), and `document.fonts?.ready` (`Math.ceil(w + 0.5)`); width transitions `380ms cubic-bezier(0.22,1,0.36,1)`.

2. Physics & Behavior
- 2D transforms (`translate(0, ±88%) scale(0.96)`), no static `will-change`; max 2 mounted spans during transition.
- Enter: transform `440ms` via `linear(0, 0.089 3.6%, 0.305 7.7%, 0.816 16.5%, 1.01 21.8%, 1.052 27.6%, 1.032 35%, 1.002 47%, 0.996 58%, 1)` (`cubic-bezier(0.22,1,0.36,1)` fallback); separate opacity `0→1` & `blur(2→0px)` `240ms cubic-bezier(0.22,1,0.36,1)`.
- Exit: `translate(0,-88%) scale(0.96)`, opacity `1→0`, `blur(0→2px)` `290ms cubic-bezier(0.32,0,0.2,1)`, unmounted at `420ms`.
- A11y: auto-interval pauses on `document.hidden`; click advances (`active:scale-[0.985]`) + announces on `sr-only role="status" aria-live="polite"` (auto-ticks silent). `prefers-reduced-motion: reduce` disables animations/transitions & auto-roll while allowing click switches.

3. Verify
- Rolling short→long (`"fluid"→"effortless"`) smoothly glides punctuation with zero clipping; rapid clicks stay aligned.
