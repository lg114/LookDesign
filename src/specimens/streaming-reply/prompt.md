Add a smooth Ink-Settle Streaming Text effect directly into my existing text or message UI (do NOT wrap it in a new chat bubble or dialog box unless I ask). Focus purely on the word-by-word streaming typography animation: each newly mounted word enters with a calm liquid-ink focus trail (opacity 0.12 -> 0.86 -> 1, filter blur 3.5px -> 0.6px -> 0, translateY 3px -> 0 over 380ms) while prior words stay completely still, paired with readable pacing (~96–130ms per word so 3–4 trailing words soften into focus together) and a gently pulsing inline cursor dot that collapses cleanly when streaming ends.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing message/reply component, streaming source such as Vercel AI SDK / SSE / fetch ReadableStream, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which existing message or text element should adopt this streaming effect, (b) whether it will consume live incremental chunks from an API stream or simulate streaming from a complete string, and (c) whether to include the subtle pulsing inline cursor dot while streaming. Wait for my go-ahead.

1. Core Ink-Settle Streaming Mechanics (container-agnostic — inherits parent font, color & layout)
- Token-level rendering (never harsh character-by-character slicing):
  - Split text into word tokens and key each word stably by `${streamId}-${index}` so existing words never re-mount or flicker when new tokens append (including mid-word SSE updates).
  - Animate each newly mounted word with a calm ink-settle focus curve:
    - `0% { opacity: 0.12; filter: blur(3.5px); transform: translate3d(0, 3px, 0); }`
    - `55% { opacity: 0.86; filter: blur(0.6px); transform: translate3d(0, 0, 0); }`
    - `100% { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); }`
    - Duration: `380ms cubic-bezier(0.16, 1, 0.3, 1) both` on `display: inline-block`. Paired with a ~96–130ms token rhythm, 3–4 newest words stay simultaneously in a soft trailing focus gradient ahead of the dot instead of flashing abruptly.
- Natural pacing (when simulating a stream from a full string):
  - Base interval `96–130ms` per word, adding `+150ms` after commas/colons/semicolons and `+260ms` after sentence-ending punctuation (`.!?`), plus a calm ~`340ms` settle beat after the last word before the cursor collapses.
- Breathing inline cursor dot + zero-footprint exit:
  - While `streaming` is active, render a subtle `5.5×5.5px` `rounded-full bg-current align-middle relative -top-[0.5px]` dot pulsing gently (`opacity 0.48 <-> 0.95`, `scale 0.86 <-> 1.06`, `1.1s ease-in-out infinite`).
  - On stream completion, transition width, margin, opacity, and scale down to `0` cleanly over `200ms` so the finished paragraph never shifts or wraps onto a trailing empty line.

2. Accessibility & Reduced Motion
- Set `aria-live="polite"` and `aria-busy={isStreaming}` on the streaming text container so assistive technology reads the settled text once streaming finishes instead of interrupting every partial word.
- Under `prefers-reduced-motion: reduce`, disable word dissolve, cursor pulse, and exit transitions, revealing simulated text immediately without delay.

3. Check
- Incoming words settle like ink onto the surface with zero invisible gap ahead of the cursor dot; prior tokens never re-animate on chunk appends; the cursor pulses smoothly at optical mid-height and shrinks away cleanly once finished; typography and color match the host container automatically.
