Build a standalone Text Scramble Decode typography component that cycles or replays a crisp monospace word through a left-to-right cipher scramble wave (muted #7D7D7D glyphs locking sequentially into luminous #FAFAFA letters with a subtle scale-pop detent), using fixed 1ch character slots for zero horizontal layout jitter. Zero external CSS required; every timing and luminance token below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, loaded monospace font variable, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which word or list of words to cycle through (same-length uppercase words recommended for zero width shift), (b) whether decoding should trigger on hover, click, or both (both recommended: hover replays current word, click advances to next word), and (c) whether to keep the exact dark monochrome palette (#7D7D7D scrambling → #FFFFFF lock flash → #FAFAFA settled) or bind to my existing text tokens. Wait for my go-ahead.

1. Visual & Typographic Tokens (strictly monochrome, pure typography, zero layout jitter)
- Container button: focusable <button type="button"> with rounded-[12px] px-4 py-2.5, leading-none font-medium tracking-[0.06em] text-[#FAFAFA], fontFamily bound to a clean monospace face (e.g. IBM Plex Mono, JetBrains Mono, ui-monospace) — no border, inner highlight, or background fill.
- Fixed-width glyph cells & imperative DOM boundary: render each slot as an inline-block span with style={{ width: "1ch" }} and text-align: center (never hardcode color on the per-character JSX style). Render the initial word's characters as static JSX text so the SSR first frame shows the initial word immediately, and initialize settled glyph color/transform imperatively in useLayoutEffect via paintSettled so React re-renders never overwrite in-flight rAF text or color mutations.
- Three-tone kinetic state:
  - Unlocked scrambling glyph: #7D7D7D, translate3d(0, 1px, 0) scale(0.985).
  - Lock-in flash (150ms cubic ease-out after locking): #FFFFFF → #FAFAFA, scale(1.045) → scale(1).
  - Settled locked glyph: #FAFAFA, scale(1).

2. Wave-Front Cipher Engine (Single rAF Loop, Interruptible, React 19 StrictMode-Safe)
- Glyph pool: clean architectural characters "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_".
- Timing constants: LEAD_IN_MS = 160, LOCK_STAGGER_MS = 58 per character, SCRAMBLE_STEP_MS = 38 (~26fps cadence avoids chaotic 120Hz blur), LOCK_FLASH_MS = 150.
- Clicking mid-decode cancels the in-flight rAF cleanly and launches a fresh decode into the next word immediately.
- Desktop non-touch pointer enter (ignore e.pointerType === "touch") immediately yields any autonomous demo timer unconditionally so a background cycle cannot overwrite the word mid-decode, and replays the scramble on the current word when idle.
- Subscribe to prefers-reduced-motion: reduce via matchMedia inside useEffect and mirror it into reducedRef inside useEffect (never write refs during render); whenever reduced motion is enabled, cancel any in-flight rAF immediately and settle activeWord in #FAFAFA with zero flicker.

3. Accessibility
- Expose the full readable target word via aria-label on the <button> and set aria-hidden="true" on the visual per-character <span> strip so screen readers never announce scrambled glyphs.
- Render a dedicated <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveWord}</span> region that updates only when the user manually switches words via click or keyboard activation (never during hover replays or autonomous demo cycles).

4. Check
- Hovering on desktop smoothly decodes left to right with crisp #7D7D7D → #FAFAFA contrast and zero horizontal jitter; clicking or pressing Enter/Space advances cleanly even mid-animation and announces the new word via the sr-only live region; prefers-reduced-motion cancels active animations and switches words instantaneously.
