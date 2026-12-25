Build a Text Scramble Decode (`react` only; no external CSS) that cycles or replays a monospace word via a left-to-right cipher wave using fixed `1ch` slots for zero horizontal jitter.

0. Setup
- Inspect stack (framework, Tailwind, monospace font var, reduced-motion); summarize briefly.
- Ask before editing: (a) word list (equal-length uppercase recommended, default `["DESIGN","MOTION","DETAIL"]`); (b) trigger on hover + click (Recommended) vs click only.

1. Visuals & Tokens
- Borderless `<button type="button">` (`rounded-[12px] px-4 py-2.5 text-[40px] leading-none medium tracking-[0.06em]`, monospace `fontFamily`).
- Per-char `<span className="inline-block text-center" style={{ width: "1ch" }}>` with static initial text for SSR; settled styles initialized in `useLayoutEffect` so re-renders never clobber `rAF`.
- Three-tone CSS vars:
  - Scrambling: `#8A8A8A`/`#7D7D7D`, `translate(0px, 1px) scale(0.985)`.
  - Lock flash (`150ms` cubic ease-out via `color-mix`): Light `#000000→#141414`, Dark `#FFFFFF→#FAFAFA`, `scale(1.045→1)`.
  - Settled: `#141414`/`#FAFAFA`, `scale(1)`.

2. Physics & Behavior
- Single interruptible `rAF` (0% CPU at rest, 2D only): pool `"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_"`, `LEAD_IN_MS=160`, `LOCK_STAGGER_MS=58`, `SCRAMBLE_STEP_MS=38`, `LOCK_FLASH_MS=150`.
- Non-touch `pointerenter` replays current word when idle; click cancels in-flight `rAF` and decodes next word; `ref` (`decodeNext`, `reset`).
- ARIA: full word in `aria-label`, `aria-hidden="true"` on char strip, `sr-only role="status"` updated on manual click/keyboard only; `prefers-reduced-motion` cancels `rAF` and settles immediately.

3. Verify
- Hover decodes left-to-right with zero shift; clicking mid-decode interrupts cleanly and announces new word; `prefers-reduced-motion` snaps in Light/Dark.
