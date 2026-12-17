Build a standalone Liquid Pull Refresh component featuring an analytical C¹-continuous SVG teardrop that stretches smoothly from the top rim as the user pulls down, thins into a delicate filament, snaps cleanly at the threshold with a recoiling ceiling stub and jelly-bouncing floating droplet, spins a crisp dark progress arc while refreshing, draws a one-stroke checkmark on completion, and springs the content back into place. Zero SVG blur filters, zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, scroll/feed container, async refresh callback, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact monochrome darkroom palette (#222222 viewport container, #FAFAFA liquid droplet, #141414 inner spinner/checkmark, #2B2B2B feed rows) or bind to my existing theme tokens, (b) whether to bind refresh completion to an async onRefresh() Promise (recommended for real feeds) or a fixed demo duration, and (c) the pull snap threshold (default 66px). Wait for my go-ahead.

1. Visual & Geometric Tokens (analytical Bézier teardrop, zero blur filters)
- Viewport container: rounded-[20px] bg-[#222222] overflow-hidden with touchAction: "none" during active pull, pure flat borderless surfaces (#222222 / #2B2B2B / #FAFAFA) with zero borders, inner highlights, or decorative shadows.
- Top liquid SVG (viewBox="0 0 240 96", preserveAspectRatio="xMidYMin meet"):
  - Attached teardrop path: 5-segment closed cubic Bézier + bottom elliptical arc (A rx ry) with C¹ tangency at ceiling (horizontal), thinning waist (vertical, neckHalfW = max(1.5, 12.5 * (1 - t)^1.38)), and droplet equator (vertical) — razor-sharp at any DPI without feGaussianBlur.
  - Recoiling ceiling stub: smooth meniscus bump at y = 0 that snaps back via an underdamped spring (stiffness = 540, zeta = 0.44) the instant the neck detaches.
  - Detached droplet: pure white circle (r = 13.5, #FAFAFA) with jelly squash/stretch (stiffness = 440, zeta = 0.54), hosting a centered #141414 spinner arc (r = 6.2, strokeWidth = 1.95) that transitions into a one-stroke checkmark ("M -4.2 0.2 L -1.2 3.2 L 4.5 -2.8") drawn via stroke-dashoffset over 210ms cubic ease-out.
  - Omit dynamic JSX attributes that paintVisuals mutates imperatively (d, opacity, strokeDasharray, strokeDashoffset) and initialize all SVG and feed transform attributes once in useLayoutEffect before first paint so React re-renders or StrictMode remounts never flash or overwrite live rAF state.
- Feed rows: keep stable React keys (key={idx}) on skeleton/feed rows so transition-[width] duration-300 ease-out animates smoothly across refreshes without remounting DOM nodes.

2. 4-Phase Physics State Machine, Accessibility & React 19 Safety (Single Demand-Driven rAF Loop)
- Pulling: progressive rubber resistance resisted = (rawDy * 108) / (rawDy + 92); inner dark arc grows 14% → 76% circumference and rotates 1:1 with pull progress.
- Detached (resisted >= 66px): neck snaps immediately while dragging, ceiling stub recoils, droplet pops into a floating circle.
- Refreshing: releasing settles the feed cleanly to 58px while the droplet hovers at y = 29px spinning at 430deg/s with breathing arc length.
- Done → Idle: checkmark draws in with a celebratory scale pop (dropScaleVel = 4.2), holds 460ms, then droplet shrinks away while feed springs back to 0px (stiffness = 300, zeta = 0.78).
- Quick tap/click (< 6px drag) or keyboard Enter/Space triggers a full guided pull-detach-refresh cycle; sync mutable refs (onRefresh, prefers-reduced-motion) inside useEffect for React 19 StrictMode safety, snapping visuals immediately when prefers-reduced-motion: reduce activates; exit any active drag safely and spring back if interactivity turns off mid-pull.
- Include a dedicated polite screen-reader live region (<span role="status" aria-live="polite" aria-atomic="true" className="sr-only">) that announces refresh progress and completion only for user-initiated refreshes (pull, click/tap, or keyboard), never during passive auto-demos.

3. Check
- Pulling down stretches a crisp white liquid teardrop whose neck visibly thins and snaps past 66px; releasing below 66px retracts cleanly without triggering refresh; releasing past 66px spins, draws the checkmark, smoothly transitions refreshed row widths in place, announces status to screen readers, and springs back smoothly.
