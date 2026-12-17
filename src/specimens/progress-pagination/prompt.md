Build a standalone GPU-composited image carousel with bare, spring-linked Pagination Dots underneath: a clean borderless rounded 4:3 card driven by a 2nd-order velocity-inheriting spring on translate3d (zero native scroll-snap hitch), supporting 1:1 mouse/touch dragging strictly clamped at the first and last slides (zero overscroll past edges), flick velocity projection, horizontal trackpad wheel, keyboard arrows, and interruptible dot clicks — with pagination dots smoothly morphing (7px #686868 ↔ 22px #FAFAFA) in the exact same rAF frame. Zero outer dot pill frame, zero play/pause button, zero external CSS required.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, image component/assets, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) the slides array (image URLs + bottom-left labels) and aspect ratio (4:3 recommended), (b) the initial active slide index (default 1), and (c) whether to keep the exact darkroom monochrome dot tokens (#686868 idle → #FAFAFA active pill, 7px → 22px) or bind to my theme tokens. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless card + bare dots)
- Wrapper: flex flex-col items-center gap-[14px], zero borders or drop shadows.
- Carousel viewport: relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#1C1C1C] with touchAction: "pan-y" so vertical page scrolling stays natural while horizontal drags glide smoothly.
- Slide track: flex h-full w-full will-change-transform translated strictly via translate3d(-pos px, 0, 0). Each slide is relative h-full w-full shrink-0 overflow-hidden with full-bleed object-cover image (decoding="async", loading="eager" only on the initial slide and immediate neighbors |i - initialIndex| <= 1, and loading="lazy" on distant slides), subtle bottom scrim linear-gradient(to top, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 45%, transparent 100%), and bottom-left label (bottom-[13px] left-[15px] text-[15px] font-semibold tracking-[-0.02em] text-white).
- Bare pagination dots row (directly below card, zero outer capsule): inline-flex items-center gap-[3px], each dot inside an accessible 22px-tall button; visual dot is h-[7px] rounded-full smoothly interpolating width 7px ↔ 22px and color #686868 ↔ #FAFAFA.

2. Velocity-Inheriting 2nd-Order GPU Spring & Same-Frame Dot Morph
- Drive track position pos via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 250 and damping = 2 * sqrt(250) * 0.92 (~29.1, silky iOS deceleration with zero overshoot wobble).
- During mouse/touch drag, track pointer 1:1 strictly clamped within [0, maxPos] (no overscroll past the first or last slide) with EMA velocity smoothing (0.55 prev + 0.45 inst; zeroed when pinned at a boundary). On release, inject releaseVel directly into the spring velocity and project landing slide via pos + releaseVel * 0.14 (with light flick threshold 220px/s) for a zero-hitch handoff.
- Paint both track translate3d and smoothstep-eased dot widths/luminance (t = lin * lin * (3 - 2 * lin)) inside the exact same frame; omit JSX inline style={{ transform }} on the track and style={{ width, backgroundColor }} on dot pills, initializing both imperatively in useLayoutEffect before first paint so React re-renders or StrictMode remounts never overwrite live rAF values.
- Support horizontal trackpad wheel with 110ms spring-snap settle, ResizeObserver alignment, StrictMode-safe ref syncing in useEffect (immediately snapping to the target slide when prefers-reduced-motion: reduce activates), and clean drag/wheel-timer teardown to the target slide if interactivity turns off mid-gesture.

3. Accessibility & Keyboard Navigation
- Carousel viewport exposes role="region" aria-roledescription="carousel" tabIndex={0} with ArrowLeft/ArrowRight/Home/End navigation.
- Dots row uses WAI-ARIA Carousel with Tabbed Slide Picker: generate a unique prefix via useId(), link each role="tab" dot (id + aria-selected + aria-controls) to its slide panel (id + role="tabpanel" + aria-roledescription="slide" + aria-labelledby + aria-hidden on inactive slides), with roving tabIndex and Arrow/Home/End navigation.

4. Check
- Dragging, flicking, trackpad swiping, or rapidly clicking dots feels liquid-smooth at 120fps with zero hitch on release, firm zero-overscroll stops on the first and last slides, and dots morphing in exact same-frame sync with the slides.
