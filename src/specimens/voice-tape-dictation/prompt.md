Build a borderless, pure-flat dark Voice Tape Dictation input capsule that cleanly separates real-time speech recognition from audio controls across a spring-expanding two-row layout: while recording, a dedicated top transcript row unfolds upward to stream live recognized words in pure clean typography (zero wave clutter beside letters), while the persistent bottom row simultaneously morphs into [Cancel X | 60fps right-to-left scrolling vertical voice tape | spring-morphed white live pill (pulsing crimson dot + tabular timer + Check)] with dual tap-to-toggle and hold-and-slide-left-to-cancel gestures. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing input/composer primitives, and whether Web Speech API / Whisper streaming / Web Audio AnalyserNode is already wired) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to connect real streaming speech recognition + Web Audio mic levels (getAudioLevel) or keep built-in demo phrases for prototyping, and (b) whether the input text should be controlled (value/onChange) or managed internally. Wait for my go-ahead.

1. Pure-Flat Dual-Row Capsule, Live Transcript Deck & Scrolling Tape (zero borders or inset highlights)
- Outer capsule shell (w-[274px] max-w-full, rounded-[22px], p-[8px], flex-col):
  - Flat tonal steps: #1E1E1E idle empty, #232323 idle with text (#262626–#272727 focus-within), #252525 while recording (subtle inhale spring 1 -> 1.014), and #2C1B1E when slide-cancel is armed.
- Top live-transcript row (h: 0 -> 26px, mb: 0 -> 8px via 2nd-order spring; px-[7px] aligned cleanly to the idle input baseline at 15px from capsule edge):
  - Shows subtle "Listening…" (#858585) before the first word arrives, then streams live recognized words with a crisp 250ms soft-ink reveal (opacity 0->1, translateY 2.5px->0, blur 2px->0) followed by a quiet 1.5px blinking caret; tints muted rose (#FCA5A5/75) when slide-cancel is armed.
- Persistent bottom row (keeps the exact same Mic button mounted across states so pointer capture never breaks):
  - Left Cancel button (28×28px rounded-full bg-[#323232] text-[#B8B8B8] X icon) unfolds smoothly only while recording.
  - Center slot crossfades cleanly between the editable idle <input> and a 60fps right-to-left scrolling vertical voice tape (SVG viewBox 0 0 148 26, 39 rounded 1.8px bars at 4px pitch, CSS edge fade mask, luminance #878787 -> #FAFAFA pulsing in sync with each recognized word or real getAudioLevel()).
  - Right morphing Mic Pill (h-[30px] rounded-full) springs imperatively (30px idle <-> 70px recording <-> 32px cancel-armed), crossfading between Mic icon, live pill face ([5px pulsing #DC2626 dot · tabular 0:00 · Check] on #FAFAFA with #141414 ink), and Trash2 on #CF3040 when cancel-armed.
  - Contextual white ArrowUp Send button (30×30px bg-[#FAFAFA] text-[#141414]) appears beside the ghost Mic when text is ready.

2. Dual Tap / Hold / Slide-Left-to-Cancel Physics & Accessibility
- Single demand-driven rAF loop drives top transcript deck open (k=320, c=27), capsule inhale scale (k=320, c=26), pill width (k=380, c=28), pill rubber-band X (k=400, c=29), tape envelope (k=290, c=25), cancel flatten/tint smoothing, and sub-pixel tape scroll (dt clamped <= 32ms; stops cleanly at rest). Initialize imperative height/width/transform in useLayoutEffect with zero JSX inline style conflicts.
- Pointer state machine on the Mic Pill (pointer capture + touch-none):
  - Pointer down starts recording immediately (0ms response).
  - Sliding left up to 54px rubber-bands the pill leftward, shrinks width toward 32px, flattens tape bars by 88%, and tints bars toward #F87171; crossing 82% arms cancel and discards on release.
  - Quick tap (< 260ms, < 5px drag) latches hands-free recording; holding longer keeps recording past the final demo word until release (commits text) or slide-cancel (discards).
  - Keyboard: Enter/Space toggles recording, Escape discards; sr-only role="status" aria-live="polite" announces manual state changes; prefers-reduced-motion disables oscillation and springs cleanly.

3. Check
- Tapping or holding Mic smoothly unfolds the top live-transcript row where recognized words appear in real time while the bottom row rolls a synced voice tape and morphs the right pill to [● 0:00 ✓]; finishing folds the bottom rail smoothly back to a 46px single-row input keeping the exact recognized text editable and ready to send.
