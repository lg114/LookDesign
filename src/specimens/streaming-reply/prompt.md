Build a container-agnostic Ink-Settle Streaming Text effect (`react` + Tailwind; zero external CSS) that focuses newly mounted words smoothly with a pulsing inline cursor dot that collapses to zero footprint on completion.

0. Setup
- Inspect stack, target message/text element, streaming source (AI SDK / SSE / ReadableStream), and reduced-motion utilities.
- Confirm before editing: target element (do not wrap in a new bubble), live chunks vs. simulated playback, and cursor dot toggle.

1. Visuals & Tokens
- Inherits parent typography, color (Light/Dark via `bg-current`), and layout with zero container chrome.
- Cursor dot: `5.5x5.5px rounded-full bg-current align-middle relative -top-[0.5px]`, `ml-[5px]` after text; collapses to `w-0 ml-0 opacity-0 scale-0` over `200ms cubic-bezier(.22,1,.36,1)` on end.

2. Physics & Behavior
- Split text on whitespace, keyed stably by `${streamId}-${index}` (bump `streamId` only on reset/shrink) so existing words never re-animate.
- Word enter (`inline-block`, `380ms cubic-bezier(.16,1,.3,1) both`): `0%` (`opacity .12, blur(3.5px), translate(0,3px)`) -> `55%` (`opacity .86, blur(.6px), translate(0,0)`) -> `100%` (`opacity 1, blur(0), translate(0,0)`).
- Cursor pulse (`1.1s ease-in-out infinite`): `opacity .48<->.95`, `scale .86<->1.06`.
- Simulated cadence: `260ms` start delay, `96 + ((i * 23) % 34)ms`/word, `+150ms` after `[,;:]`, `+260ms` after `[.!?]`, `340ms` settle beat before cursor exit.
- A11y: `aria-live="polite"`, `aria-busy={isStreaming}`; disable animations and reveal text immediately under `prefers-reduced-motion`.

3. Verify
- 3–4 trailing words soften into focus; prior tokens stay still on append; cursor pulses at mid-height and collapses cleanly with zero line shift.
