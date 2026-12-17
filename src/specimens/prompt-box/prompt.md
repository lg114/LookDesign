Build a borderless, pure-tonal flat dark Prompt Box capsule component with tonal focus lift, auto-growing textarea (CSS field-sizing: content), IME-safe Enter-to-submit, "Launch into Send" text exit transition, and a monochrome Thinking state (4-bar harmonic equalizer + anodized capsule surface sheen + metallic shimmer + variable-speed orbital Stop button). All UI icons use lucide-react (ArrowUp, Square). Zero external CSS required; every token below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, submit handler / streaming abort hook, theme tokens) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the borderless pure-tonal capsule tokens (#1E1E1E resting, #232323 ready, #272727 focus-within, #242424 thinking) or bind to my theme tokens, and (b) whether to connect onSubmit/onStop to an existing chat API. Wait for my go-ahead.

1. Borderless Pure-Tonal Hierarchy (zero borders, strokes, or inset shadows)
- Capsule shell (<form>): flex w-[264px] max-w-full items-end gap-[8px] overflow-hidden rounded-[24px] py-[8px] pr-[8px] pl-[16px], flat surfaces differentiated purely by luminance:
  - Resting empty: bg-[#1E1E1E].
  - Ready (has text): bg-[#232323].
  - Focus-within: cleanly lifts one tonal step to bg-[#272727] with zero outer halo or border; the submit button retains focus-visible:outline-white/75 for keyboard navigation.
  - Launching / Thinking: bg-[#242424].
- Auto-growing <textarea>: w-full height-auto resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] text-[#FAFAFA] placeholder:text-[#7D7D7D] min-h-[30px] max-h-[96px] [field-sizing:content]. Explicit w-full guarantees zero horizontal shift while vertical height adapts to multi-line content.
- Launch into Send (190ms transition on submit):
  - Keep a single-line ghost copy of the submitted prompt translating up-right toward the send button (translate3d(18px, -6px, 0) scale(0.95), 2px soft blur-fade) as the textarea fades out and the action circle briefly recoils (scale-[0.88]).
- Monochrome Equalizer + Anodized Sheen Thinking State:
  - Subtle left-to-right surface sheen band (w-[44%], rgba(255,255,255,0.055), 2.1s infinite translate3d sweep) masked inside the rounded capsule.
  - 4 harmonic vertical equalizer hairline bars (w-[2px], heights 9/13/11/8px animating scaleY 0.38->1 with 140ms stagger) + "Thinking…" metallic shimmer (#686868 -> #FAFAFA -> #686868).
- 3-state Morphing Action / Stop Button (30×30 rounded-full shrink-0):
  - Empty idle: bg-[#292929] text-[#757575] scale-[0.96] with ArrowUp.
  - Ready (has text): crisp white bg-[#FAFAFA] text-[#141414] scale-100 with hover:scale-[1.04].
  - Launching / Thinking: ArrowUp fires upward (-translate-y-[6px] opacity-0) while button settles to bg-[#2E2E2E] (hover #3A3A3A) ringed by an organic variable-speed orbital arc (1.1s cubic-bezier(0.55,0.15,0.45,0.85)) over a 14% white track, framing a centered rounded white Square (10×10).

2. IME-Safe Keyboard & Accessibility
- Associate <textarea> with a visually hidden <label htmlFor={useId()}> and keep an explicit <button type="submit"> with focus-visible:outline-white/75.
- Guard Enter without Shift using e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 before formRef.current?.requestSubmit().
- Announce manual submit/stop state via a dedicated always-mounted sr-only role="status" aria-live="polite" node (never on an aria-hidden visual indicator).
- Under prefers-reduced-motion: reduce, disable launch blur/motion, surface sheen sweep, equalizer pulse, shimmer sweep, and orbital rotation cleanly.

3. Check
- Resting pill renders cleanly flat with zero inset highlights or side borders; clicking to focus lifts surface luminance with zero outer halo; typing lights up the white Send button; submitting sweeps text toward the firing ArrowUp, triggers equalizer bars + capsule sheen + orbital Stop button; clicking Stop cancels cleanly and focuses the input.
