"use client";

import React, { useCallback, useEffect, useId, useState } from "react";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export interface ThemeEclipseToggleProps {
  /** Controlled light/dark state (true = light mode, false = dark mode) */
  isLight?: boolean;
  defaultLight?: boolean;
  /** Enable full-page View Transitions circular reveal starting from the button edge */
  viewTransition?: boolean;
  onChange?: (nextIsLight: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function ThemeEclipseToggle({
  isLight: controlledLight,
  defaultLight = false,
  viewTransition = false,
  onChange,
  disabled = false,
  className = "",
}: ThemeEclipseToggleProps) {
  const [internalLight, setInternalLight] = useState(defaultLight);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const isLight = controlledLight !== undefined ? controlledLight : internalLight;
  const maskId = useId();

  useEffect(() => {
    if (disabled) {
      setIsHovered(false);
      setIsPressed(false);
    }
  }, [disabled]);

  const handleToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      e.stopPropagation();
      const next = !isLight;
      const commit = () => {
        if (controlledLight === undefined) setInternalLight(next);
        onChange?.(next);
      };

      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!viewTransition || reduced || typeof doc.startViewTransition !== "function") {
        commit();
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const startR = rect.width / 2;
      const maxR = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = doc.startViewTransition(commit);
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(${startR}px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`],
            },
            {
              duration: 560,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {});
    },
    [disabled, controlledLight, isLight, onChange, viewTransition]
  );

  const hoverActive = !disabled && isHovered;
  const pressActive = !disabled && isPressed;

  const svgRotate = isLight
    ? hoverActive ? 15 : 0
    : hoverActive ? -6 : -16;

  const maskTranslate = isLight
    ? "translate3d(10px, -10px, 0)"
    : hoverActive
      ? "translate3d(0.9px, -0.9px, 0)"
      : "translate3d(0px, 0px, 0)";

  const discScale = isLight
    ? pressActive ? 0.54 : hoverActive ? 0.61 : 0.58
    : pressActive ? 0.94 : 1;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={isLight}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      onPointerEnter={(e) => {
        if (!disabled && e.pointerType !== "touch") setIsHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") {
          setIsHovered(false);
          setIsPressed(false);
        }
      }}
      onPointerDown={(e) => {
        if (disabled) return;
        e.stopPropagation();
        setIsPressed(true);
      }}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onClick={(e) => {
        setIsPressed(false);
        handleToggle(e);
      }}
      className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full select-none transition-[background-color,color,transform] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        isLight
          ? "bg-[#FFFFFF] text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/40"
          : "bg-[#222222] text-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
      } ${
        disabled
          ? "pointer-events-none"
          : isLight
            ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#F5F5F5] active:scale-[0.91]"
            : "cursor-pointer [@media(hover:hover)]:hover:bg-[#2B2B2B] active:scale-[0.91]"
      } ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="h-[22px] w-[22px] overflow-visible motion-reduce:!transition-none"
        style={{
          transform: `rotate(${svgRotate}deg)`,
          transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="white" />
            <circle
              cx="16.8"
              cy="7.2"
              r="6.2"
              fill="black"
              className="motion-reduce:!transition-none"
              style={{
                transform: maskTranslate,
                transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          </mask>
        </defs>

        <circle
          cx="12"
          cy="12"
          r="7.4"
          fill="currentColor"
          mask={`url(#${maskId})`}
          className="motion-reduce:!transition-none"
          style={{
            transformOrigin: "12px 12px",
            transform: `scale(${discScale})`,
            transition: "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />

        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          {RAY_ANGLES.map((deg, idx) => (
            <g key={deg} transform={`rotate(${deg} 12 12)`}>
              <line
                x1="12"
                y1="2.2"
                x2="12"
                y2="4.1"
                className="motion-reduce:!transition-none"
                style={{
                  transformOrigin: "12px 3.15px",
                  opacity: isLight ? 1 : 0,
                  transform: isLight
                    ? `translateY(${hoverActive ? "-0.55px" : "0px"}) scaleY(1)`
                    : "translateY(4.2px) scaleY(0.35)",
                  transition: isLight
                    ? `opacity 240ms cubic-bezier(0.22, 1, 0.36, 1) ${55 + idx * 14}ms, transform 380ms cubic-bezier(0.22, 1, 0.36, 1) ${45 + idx * 14}ms`
                    : "opacity 150ms ease-out 0ms, transform 260ms cubic-bezier(0.32, 0.72, 0, 1) 0ms",
                }}
              />
            </g>
          ))}
        </g>
      </svg>
    </button>
  );
}
