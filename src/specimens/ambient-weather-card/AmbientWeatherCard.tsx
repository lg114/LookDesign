"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Snowflake,
  Sun,
} from "lucide-react";

export type WeatherId = "clear" | "cloudy" | "rain" | "snow" | "fog" | "storm";

/**
 * Orthogonal atmospheric layer weights (0..1).
 * Combine any subset via customAtmosphere to represent sleet, drizzle,
 * windy clear, haze, or heavy storm without adding new visual assets.
 */
export interface WeatherAtmosphereRecipe {
  bgRgb: readonly [number, number, number];
  glowRgb: readonly [number, number, number];
  glowOpacity: number;
  sun: number;
  sunX: number;
  sunY: number;
  sunScale: number;
  clouds: number;
  cloudDarkness: number;
  rain: number;
  snow: number;
  wind: number;
  fog: number;
  lightning: number;
}

export interface WeatherPreset {
  id: WeatherId;
  label: string;
  temp: number;
  metric: string;
  recipe: WeatherAtmosphereRecipe;
}

export const WEATHER_PRESETS: readonly WeatherPreset[] = [
  {
    id: "clear",
    label: "Clear",
    temp: 24,
    metric: "Feels 23°",
    recipe: {
      bgRgb: [35, 30, 25],
      glowRgb: [245, 185, 81],
      glowOpacity: 0.11,
      sun: 1,
      sunX: 212,
      sunY: 46,
      sunScale: 1,
      clouds: 0,
      cloudDarkness: 0,
      rain: 0,
      snow: 0,
      wind: 0.1,
      fog: 0,
      lightning: 0,
    },
  },
  {
    id: "cloudy",
    label: "Cloudy",
    temp: 19,
    metric: "Clouds 68%",
    recipe: {
      bgRgb: [29, 33, 39],
      glowRgb: [148, 163, 184],
      glowOpacity: 0.08,
      sun: 0.62,
      sunX: 192,
      sunY: 36,
      sunScale: 0.84,
      clouds: 1,
      cloudDarkness: 0.18,
      rain: 0,
      snow: 0,
      wind: 0.25,
      fog: 0.08,
      lightning: 0,
    },
  },
  {
    id: "rain",
    label: "Rain",
    temp: 14,
    metric: "Rain 4 mm",
    recipe: {
      bgRgb: [23, 31, 41],
      glowRgb: [96, 165, 250],
      glowOpacity: 0.09,
      sun: 0,
      sunX: 186,
      sunY: 54,
      sunScale: 0.68,
      clouds: 1,
      cloudDarkness: 0.68,
      rain: 0.82,
      snow: 0,
      wind: 0.42,
      fog: 0.12,
      lightning: 0,
    },
  },
  {
    id: "snow",
    label: "Snow",
    temp: -1,
    metric: "Snow 2 cm",
    recipe: {
      bgRgb: [27, 34, 44],
      glowRgb: [224, 242, 254],
      glowOpacity: 0.1,
      sun: 0,
      sunX: 186,
      sunY: 54,
      sunScale: 0.68,
      clouds: 0.88,
      cloudDarkness: 0.32,
      rain: 0,
      snow: 1,
      wind: 0.22,
      fog: 0.2,
      lightning: 0,
    },
  },
  {
    id: "fog",
    label: "Fog",
    temp: 13,
    metric: "Vis 0.8 km",
    recipe: {
      bgRgb: [28, 32, 37],
      glowRgb: [216, 224, 234],
      glowOpacity: 0.14,
      sun: 0.08,
      sunX: 206,
      sunY: 42,
      sunScale: 0.88,
      clouds: 0.36,
      cloudDarkness: 0.28,
      rain: 0,
      snow: 0,
      wind: 0.12,
      fog: 1,
      lightning: 0,
    },
  },
  {
    id: "storm",
    label: "Storm",
    temp: 12,
    metric: "Gust 48 km/h",
    recipe: {
      bgRgb: [21, 24, 36],
      glowRgb: [165, 180, 252],
      glowOpacity: 0.1,
      sun: 0,
      sunX: 186,
      sunY: 54,
      sunScale: 0.65,
      clouds: 1,
      cloudDarkness: 1,
      rain: 1,
      snow: 0,
      wind: 1,
      fog: 0.15,
      lightning: 1,
    },
  },
];

// Daytime sky palette used automatically in Light Mode (white typography stays >= 4.65:1 AA)
const DAYTIME_SKY_OVERRIDES: Record<
  WeatherId,
  Pick<WeatherAtmosphereRecipe, "bgRgb" | "glowRgb" | "glowOpacity">
> = {
  clear: { bgRgb: [46, 122, 209], glowRgb: [255, 248, 225], glowOpacity: 0.13 },
  cloudy: { bgRgb: [86, 111, 138], glowRgb: [236, 242, 250], glowOpacity: 0.11 },
  rain: { bgRgb: [64, 86, 112], glowRgb: [191, 219, 254], glowOpacity: 0.1 },
  snow: { bgRgb: [78, 108, 140], glowRgb: [240, 249, 255], glowOpacity: 0.11 },
  fog: { bgRgb: [94, 108, 122], glowRgb: [241, 245, 249], glowOpacity: 0.12 },
  storm: { bgRgb: [46, 56, 82], glowRgb: [165, 180, 252], glowOpacity: 0.1 },
};

function resolveThemeRecipe(
  preset: WeatherPreset,
  customAtmosphere: Partial<WeatherAtmosphereRecipe> | undefined,
  isDark: boolean
): WeatherAtmosphereRecipe {
  return {
    ...preset.recipe,
    ...(isDark ? null : DAYTIME_SKY_OVERRIDES[preset.id]),
    ...customAtmosphere,
  };
}

export interface AmbientWeatherCardProps {
  /** Controlled weather preset id (uncontrolled when omitted). */
  weather?: WeatherId;
  /** Default preset when uncontrolled. */
  defaultWeather?: WeatherId;
  /** Optional partial overrides for custom weather combinations (e.g. sleet). */
  customAtmosphere?: Partial<WeatherAtmosphereRecipe>;
  /** Optional temperature override. */
  temperature?: number;
  /** Optional condition label override. */
  label?: string;
  /** Optional secondary metric override. */
  metric?: string;
  /** Show the bottom 6-preset switcher bar (default: true). */
  showControls?: boolean;
  disabled?: boolean;
  onWeatherChange?: (next: WeatherId) => void;
  onInteract?: () => void;
  className?: string;
}

const RAIN_COUNT = 16;
const SNOW_COUNT = 16;

// Deterministic particle seeds aligned strictly beneath the cloud canopy (x ~ 142..252)
const RAIN_SEEDS = Array.from({ length: RAIN_COUNT }, (_, i) => {
  const depth = i % 2 === 0 ? 1 : 0.68;
  return {
    x: 146 + ((i * 29) % 104),
    yOffset: (i * 21) % 88,
    speed: (132 + (i % 5) * 18) * depth,
    len: (9.5 + (i % 3) * 2.5) * depth,
    alpha: (0.3 + (i % 4) * 0.11) * depth,
  };
});

const SNOW_SEEDS = Array.from({ length: SNOW_COUNT }, (_, i) => {
  const near = i % 2 === 0;
  return {
    x: 142 + ((i * 31) % 110),
    yOffset: (i * 19) % 88,
    speed: near ? 24 + (i % 4) * 4 : 15 + (i % 3) * 3,
    radius: near ? 2.05 - (i % 3) * 0.22 : 1.3 + (i % 2) * 0.2,
    swayAmp: near ? 6.5 : 4.0,
    swayFreq: 1.4 + (i % 4) * 0.32,
    phase: i * 1.17,
    alpha: near ? 0.8 : 0.48,
  };
});

// 3 alternating branched storm lightning paths emerging cleanly beneath the front cloud belly
const LIGHTNING_BOLTS = [
  "M 206 58 L 195 79 L 204 79 L 191 105 M 199 79 L 208 92",
  "M 176 59 L 167 77 L 175 77 L 164 100 M 172 77 L 180 89",
  "M 226 57 L 217 77 L 225 77 L 213 102 M 221 77 L 230 89",
] as const;

// Restrained semantic highlight tint for the active bottom preset icon
const ACTIVE_ICON_TINT: Record<WeatherId, string> = {
  clear: "text-[#FCD34D]",
  cloudy: "text-[#F1F5F9]",
  rain: "text-[#93C5FD]",
  snow: "text-[#E0F2FE]",
  fog: "text-[#CBD5E1]",
  storm: "text-[#C7D2FE]",
};

const FOG_PLUMES = [
  { x0: 44, y: 66, rx: 102, ry: 30, speed: 12.5, dir: -1, alpha: 0.78, bobPhase: 0.2 },
  { x0: 214, y: 84, rx: 112, ry: 34, speed: 9.2, dir: 1, alpha: 0.92, bobPhase: 1.9 },
  { x0: 122, y: 108, rx: 94, ry: 27, speed: 15.0, dir: -1, alpha: 0.85, bobPhase: 3.4 },
  { x0: 290, y: 54, rx: 86, ry: 25, speed: 7.4, dir: 1, alpha: 0.62, bobPhase: 4.8 },
] as const;

// NumberFlow Odometer temperature wheel constants (hundreds, tens, ones)
const TEMP_PLACES = [100, 10, 1] as const;
const TEMP_SLOT_COUNT = TEMP_PLACES.length;
const TEMP_CELL_H = 44;
const DEFAULT_DIGIT_W = 22;
const DEFAULT_SIGN_W = 14;
const WHEEL_DIGITS = Array.from({ length: 30 }, (_, i) => i % 10);

interface DigitSlotPhysics {
  active: boolean;
  digit: number;
  wheel: number;
  wheelVel: number;
  targetWheel: number;
  width: number;
  widthVel: number;
  targetWidth: number;
  opacity: number;
  opacityVel: number;
  targetOpacity: number;
}

function decomposeTemp(temp: number): {
  negative: boolean;
  digits: Array<{ active: boolean; digit: number }>;
} {
  const negative = temp < 0;
  const abs = Math.abs(Math.round(temp));
  return {
    negative,
    digits: TEMP_PLACES.map((place, idx) => {
      const isOnes = idx === TEMP_SLOT_COUNT - 1;
      const active = isOnes || abs >= place;
      const digit = Math.floor(abs / place) % 10;
      return { active, digit };
    }),
  };
}

function createInitialDigitSlots(temp: number, digitW: number): DigitSlotPhysics[] {
  return decomposeTemp(temp).digits.map(({ active, digit }) => ({
    active,
    digit,
    wheel: digit,
    wheelVel: 0,
    targetWheel: digit,
    width: active ? digitW : 0,
    widthVel: 0,
    targetWidth: active ? digitW : 0,
    opacity: active ? 1 : 0,
    opacityVel: 0,
    targetOpacity: active ? 1 : 0,
  }));
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function presetIndexOf(id: WeatherId): number {
  const idx = WEATHER_PRESETS.findIndex((p) => p.id === id);
  return idx >= 0 ? idx : 0;
}

function WeatherIcon({ id }: { id: WeatherId }) {
  if (id === "clear") return <Sun className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />;
  if (id === "cloudy") return <Cloud className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />;
  if (id === "rain") return <CloudRain className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />;
  if (id === "snow") return <Snowflake className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />;
  if (id === "fog") return <CloudFog className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />;
  return <CloudLightning className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />;
}

export function AmbientWeatherCard({
  weather,
  defaultWeather = "clear",
  customAtmosphere,
  temperature,
  label,
  metric,
  showControls = true,
  disabled = false,
  onWeatherChange,
  onInteract,
  className = "",
}: AmbientWeatherCardProps) {
  const uid = useId();
  const sunCoronaGradId = `${uid}-sun-corona`;
  const sunDiscGradId = `${uid}-sun-disc`;
  const backCloudGradId = `${uid}-cloud-back`;
  const frontCloudGradId = `${uid}-cloud-front`;
  const fogVeilGradId = `${uid}-fog-veil`;
  const fogSunGradId = `${uid}-fog-sun`;
  const fogWaveBackGradId = `${uid}-fog-wb`;
  const fogWaveFrontGradId = `${uid}-fog-wf`;
  const fogPlumeGradId = `${uid}-fog-plume`;

  const [internalIdx, setInternalIdx] = useState(() => presetIndexOf(defaultWeather));
  const activeIdx = weather !== undefined ? presetIndexOf(weather) : internalIdx;

  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const currentPreset = WEATHER_PRESETS[activeIdx];
  const displayTemp = temperature ?? currentPreset.temp;
  const displayLabel = label ?? currentPreset.label;
  const displayMetric = metric ?? currentPreset.metric;
  const targetRecipe: WeatherAtmosphereRecipe = {
    ...currentPreset.recipe,
    ...customAtmosphere,
  };

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const cardRef = useRef<HTMLDivElement | null>(null);
  const skyGlowRef = useRef<SVGCircleElement | null>(null);
  const sunGroupRef = useRef<SVGGElement | null>(null);
  const sunCoronaRef = useRef<SVGCircleElement | null>(null);
  const backCloudRef = useRef<SVGGElement | null>(null);
  const frontCloudRef = useRef<SVGGElement | null>(null);
  const backCloudTopStopRef = useRef<SVGStopElement | null>(null);
  const backCloudBotStopRef = useRef<SVGStopElement | null>(null);
  const frontCloudTopStopRef = useRef<SVGStopElement | null>(null);
  const frontCloudBotStopRef = useRef<SVGStopElement | null>(null);
  const rainGroupRef = useRef<SVGGElement | null>(null);
  const snowGroupRef = useRef<SVGGElement | null>(null);
  const windGroupRef = useRef<SVGGElement | null>(null);
  const rainLineRefs = useRef<Array<SVGLineElement | null>>([]);
  const snowDotRefs = useRef<Array<SVGCircleElement | null>>([]);
  const fogLayerRef = useRef<SVGGElement | null>(null);
  const fogSunRef = useRef<SVGCircleElement | null>(null);
  const fogWaveBackRef = useRef<SVGPathElement | null>(null);
  const fogWaveFrontRef = useRef<SVGPathElement | null>(null);
  const fogPlumeRefs = useRef<Array<SVGEllipseElement | null>>([]);
  const windPathRefs = useRef<Array<SVGPathElement | null>>([]);
  const boltGroupRef = useRef<SVGGElement | null>(null);
  const boltGlowRef = useRef<SVGPathElement | null>(null);
  const boltCoreRef = useRef<SVGPathElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabPillRef = useRef<HTMLSpanElement | null>(null);
  const measureDigitRef = useRef<HTMLSpanElement | null>(null);
  const measureSignRef = useRef<HTMLSpanElement | null>(null);
  const signSlotRef = useRef<HTMLSpanElement | null>(null);
  const digitSlotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const digitStripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const metaGroupRef = useRef<HTMLDivElement | null>(null);

  // React 19 StrictMode-safe refs
  const reducedRef = useRef(reducedMotion);
  const isDarkThemeRef = useRef(true);
  const inViewRef = useRef(true);
  const activeIdxRef = useRef(activeIdx);
  const customAtmosphereRef = useRef(customAtmosphere);
  const targetRecipeRef = useRef<WeatherAtmosphereRecipe>(targetRecipe);
  const onWeatherChangeRef = useRef(onWeatherChange);
  const onInteractRef = useRef(onInteract);
  const glyphMetricsRef = useRef({
    digitW: DEFAULT_DIGIT_W,
    signW: DEFAULT_SIGN_W,
  });

  const initPreset = WEATHER_PRESETS[presetIndexOf(weather ?? defaultWeather)];
  const init = initPreset.recipe;
  const initTemp = temperature ?? initPreset.temp;
  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    clock: 0,
    r: init.bgRgb[0],
    g: init.bgRgb[1],
    b: init.bgRgb[2],
    glowR: init.glowRgb[0],
    glowG: init.glowRgb[1],
    glowB: init.glowRgb[2],
    glowOp: init.glowOpacity,
    sun: init.sun,
    sunX: init.sunX,
    sunY: init.sunY,
    sunScale: init.sunScale,
    clouds: init.clouds,
    cloudDarkness: init.cloudDarkness,
    rain: init.rain,
    snow: init.snow,
    wind: init.wind,
    fog: init.fog,
    lightning: init.lightning,
    cloudDrift: 0,
    windPhase: 0,
    rainPos: RAIN_SEEDS.map((s) => s.yOffset),
    snowPos: SNOW_SEEDS.map((s) => s.yOffset),
    lightningCooldown: 0.7,
    lightningPulse: 0,
    boltVariant: 0,
    isReturnStroke: false,
    parX: 0,
    parXVel: 0,
    targetParX: 0,
    parY: 0,
    parYVel: 0,
    targetParY: 0,
    tempValue: initTemp,
    digitSlots: createInitialDigitSlots(initTemp, DEFAULT_DIGIT_W),
    signWidth: initTemp < 0 ? DEFAULT_SIGN_W : 0,
    signWidthVel: 0,
    targetSignWidth: initTemp < 0 ? DEFAULT_SIGN_W : 0,
    signOpacity: initTemp < 0 ? 1 : 0,
    signOpacityVel: 0,
    targetSignOpacity: initTemp < 0 ? 1 : 0,
    metaRoll: 1,
    metaRollVel: 0,
    metaDir: 1 as 1 | -1,
    pillX: 3,
    pillXVel: 0,
    targetPillX: 3,
    pillW: 38,
    pillWVel: 0,
    targetPillW: 38,
  });

  useEffect(() => {
    onWeatherChangeRef.current = onWeatherChange;
  }, [onWeatherChange]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const flash = clamp(a.lightningPulse, 0, 1);

    const px = a.parX;
    const py = a.parY;

    // 1. Background card surface RGB + subtle storm sky flash
    if (cardRef.current) {
      const rr = Math.round(clamp(a.r + flash * 24, 0, 255));
      const gg = Math.round(clamp(a.g + flash * 28, 0, 255));
      const bb = Math.round(clamp(a.b + flash * 42, 0, 255));
      cardRef.current.style.backgroundColor = `rgb(${rr}, ${gg}, ${bb})`;
    }

    // 1b. Subtle semantic ambient sky bloom in top-right quadrant (far depth)
    if (skyGlowRef.current) {
      const gr = Math.round(clamp(a.glowR, 0, 255));
      const gg = Math.round(clamp(a.glowG, 0, 255));
      const gb = Math.round(clamp(a.glowB, 0, 255));
      const gOp = clamp(a.glowOp + flash * 0.1, 0, 0.26);
      skyGlowRef.current.setAttribute("cx", (214 - px * 2.4).toFixed(2));
      skyGlowRef.current.setAttribute("cy", (42 - py * 1.6).toFixed(2));
      skyGlowRef.current.setAttribute("fill", `rgb(${gr}, ${gg}, ${gb})`);
      skyGlowRef.current.setAttribute("fill-opacity", gOp.toFixed(3));
    }

    // 2. Celestial Sun + soft radial breathing corona (far depth parallax)
    if (sunGroupRef.current) {
      const sunOp = clamp(a.sun, 0, 1);
      sunGroupRef.current.setAttribute(
        "transform",
        `translate(${(a.sunX - px * 2.2).toFixed(2)} ${(a.sunY - py * 1.5).toFixed(2)}) scale(${a.sunScale.toFixed(3)})`
      );
      sunGroupRef.current.setAttribute("opacity", sunOp.toFixed(3));
    }
    const breath = reducedRef.current ? 0 : Math.sin(a.clock * 1.65);
    if (sunCoronaRef.current) {
      sunCoronaRef.current.setAttribute("r", (44 + breath * 3.6).toFixed(2));
    }

    // 3. Dual-depth clouds (organic compound drift + top-lit/bottom-shaded gradient + cloud-belly lightning bounce)
    const cloudOp = clamp(a.clouds, 0, 1);
    const driftBack = reducedRef.current
      ? 0
      : Math.sin(a.cloudDrift * 0.42) * 4.2 + Math.sin(a.cloudDrift * 0.19 + 1.1) * 2.2;
    const driftFront = reducedRef.current
      ? 0
      : Math.cos(a.cloudDrift * 0.54) * 5.2 + Math.sin(a.cloudDrift * 0.27 + 2.4) * 2.4;
    const cloudSlide = (1 - cloudOp) * 26;

    if (backCloudRef.current) {
      backCloudRef.current.setAttribute(
        "transform",
        `translate(${(134 + driftBack + cloudSlide + px * 3.0).toFixed(2)} ${(20 + py * 1.8).toFixed(2)})`
      );
      backCloudRef.current.setAttribute("opacity", (cloudOp * 0.84).toFixed(3));
    }
    if (frontCloudRef.current) {
      frontCloudRef.current.setAttribute(
        "transform",
        `translate(${(148 + driftFront + cloudSlide * 1.15 + px * 5.0).toFixed(2)} ${(29 + py * 2.6).toFixed(2)})`
      );
      frontCloudRef.current.setAttribute("opacity", cloudOp.toFixed(3));
    }

    const dk = clamp(a.cloudDarkness, 0, 1);
    const isDark = isDarkThemeRef.current;
    if (backCloudTopStopRef.current && backCloudBotStopRef.current) {
      const tr = Math.round(clamp(lerp(isDark ? 96 : 226, isDark ? 48 : 88, dk) + flash * 20, 0, 255));
      const tg = Math.round(clamp(lerp(isDark ? 106 : 234, isDark ? 56 : 102, dk) + flash * 24, 0, 255));
      const tb = Math.round(clamp(lerp(isDark ? 120 : 246, isDark ? 74 : 124, dk) + flash * 38, 0, 255));
      const br = Math.round(clamp(lerp(isDark ? 68 : 186, isDark ? 30 : 58, dk) + flash * 56, 0, 255));
      const bg = Math.round(clamp(lerp(isDark ? 76 : 200, isDark ? 36 : 70, dk) + flash * 66, 0, 255));
      const bb = Math.round(clamp(lerp(isDark ? 90 : 218, isDark ? 52 : 92, dk) + flash * 96, 0, 255));
      backCloudTopStopRef.current.setAttribute("stop-color", `rgb(${tr}, ${tg}, ${tb})`);
      backCloudBotStopRef.current.setAttribute("stop-color", `rgb(${br}, ${bg}, ${bb})`);
    }
    if (frontCloudTopStopRef.current && frontCloudBotStopRef.current) {
      const tr = Math.round(clamp(lerp(isDark ? 124 : 246, isDark ? 62 : 108, dk) + flash * 28, 0, 255));
      const tg = Math.round(clamp(lerp(isDark ? 134 : 250, isDark ? 72 : 122, dk) + flash * 34, 0, 255));
      const tb = Math.round(clamp(lerp(isDark ? 148 : 255, isDark ? 92 : 144, dk) + flash * 52, 0, 255));
      // Lightning illuminates the cloud underside much stronger than the top
      const br = Math.round(clamp(lerp(isDark ? 82 : 206, isDark ? 38 : 70, dk) + flash * 82, 0, 255));
      const bg = Math.round(clamp(lerp(isDark ? 91 : 218, isDark ? 46 : 84, dk) + flash * 96, 0, 255));
      const bb = Math.round(clamp(lerp(isDark ? 106 : 234, isDark ? 66 : 108, dk) + flash * 132, 0, 255));
      frontCloudTopStopRef.current.setAttribute("stop-color", `rgb(${tr}, ${tg}, ${tb})`);
      frontCloudBotStopRef.current.setAttribute("stop-color", `rgb(${br}, ${bg}, ${bb})`);
    }

    // 4. Rain streaks (originating cleanly beneath cloud canopy, wind-slanted)
    if (rainGroupRef.current) {
      rainGroupRef.current.setAttribute(
        "transform",
        `translate(${(px * 4.2).toFixed(2)} ${(py * 2.2).toFixed(2)})`
      );
    }
    const rainWeight = clamp(a.rain, 0, 1);
    const slantDx = -(2.2 + a.wind * 4.4);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const line = rainLineRefs.current[i];
      if (!line) continue;
      if (rainWeight < 0.01) {
        line.setAttribute("stroke-opacity", "0");
        continue;
      }
      const s = RAIN_SEEDS[i];
      const y = 54 + a.rainPos[i];
      const edgeFade = clamp((y - 54) / 14, 0, 1) * clamp((142 - y) / 22, 0, 1);
      const x1 = s.x;
      const y1 = y;
      const x2 = x1 + slantDx * (s.len / 10);
      const y2 = y1 + s.len;

      line.setAttribute("x1", x1.toFixed(1));
      line.setAttribute("y1", y1.toFixed(1));
      line.setAttribute("x2", x2.toFixed(1));
      line.setAttribute("y2", y2.toFixed(1));
      line.setAttribute("stroke-opacity", (s.alpha * rainWeight * edgeFade).toFixed(3));
    }

    // 5. Snow flakes (drifting gently from beneath cloud canopy)
    if (snowGroupRef.current) {
      snowGroupRef.current.setAttribute(
        "transform",
        `translate(${(px * 4.4).toFixed(2)} ${(py * 2.2).toFixed(2)})`
      );
    }
    const snowWeight = clamp(a.snow, 0, 1);
    for (let i = 0; i < SNOW_COUNT; i++) {
      const dot = snowDotRefs.current[i];
      if (!dot) continue;
      if (snowWeight < 0.01) {
        dot.setAttribute("fill-opacity", "0");
        continue;
      }
      const s = SNOW_SEEDS[i];
      const y = 50 + a.snowPos[i];
      const sway = reducedRef.current ? 0 : Math.sin(a.clock * s.swayFreq + s.phase) * s.swayAmp;
      const edgeFade = clamp((y - 50) / 14, 0, 1) * clamp((138 - y) / 22, 0, 1);

      dot.setAttribute("cx", (s.x + sway).toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      dot.setAttribute("fill-opacity", (s.alpha * snowWeight * edgeFade).toFixed(3));
    }

    // 6. Volumetric Drifting Mist Veil (foreground depth parallax)
    const fogWeight = clamp(a.fog, 0, 1);
    if (fogLayerRef.current) {
      fogLayerRef.current.setAttribute("opacity", fogWeight.toFixed(3));
      fogLayerRef.current.setAttribute(
        "transform",
        `translate(${(px * 5.6).toFixed(2)} ${(py * 2.4).toFixed(2)})`
      );
    }
    if (fogWeight > 0.005) {
      const fogTime = reducedRef.current ? 0 : a.clock;
      if (fogSunRef.current) {
        const hazeBreath = reducedRef.current ? 0 : Math.sin(fogTime * 0.9) * 4;
        fogSunRef.current.setAttribute("r", (56 + hazeBreath).toFixed(2));
      }
      if (fogWaveBackRef.current) {
        const shiftBack = -((fogTime * 11) % 266);
        fogWaveBackRef.current.setAttribute("transform", `translate(${shiftBack.toFixed(2)} 0)`);
      }
      if (fogWaveFrontRef.current) {
        const shiftFront = ((fogTime * 16.5) % 266) - 266;
        fogWaveFrontRef.current.setAttribute("transform", `translate(${shiftFront.toFixed(2)} 0)`);
      }
      const span = 500;
      for (let i = 0; i < FOG_PLUMES.length; i++) {
        const plume = fogPlumeRefs.current[i];
        if (!plume) continue;
        const p = FOG_PLUMES[i];
        const rawX = p.x0 + fogTime * p.speed * p.dir;
        const cx = ((((rawX + 115) % span) + span) % span) - 115;
        const bobY = reducedRef.current ? 0 : Math.sin(fogTime * 0.55 + p.bobPhase) * 3.5;
        plume.setAttribute("cx", cx.toFixed(1));
        plume.setAttribute("cy", (p.y + bobY).toFixed(1));
        plume.setAttribute("fill-opacity", p.alpha.toFixed(3));
      }
    }

    // 7. Wind streak ribbons (active on strong wind / storm gusts)
    if (windGroupRef.current) {
      windGroupRef.current.setAttribute(
        "transform",
        `translate(${(px * 3.6).toFixed(2)} ${(py * 1.8).toFixed(2)})`
      );
    }
    const windVis = clamp((a.wind - 0.55) / 0.45, 0, 1);
    for (let i = 0; i < 3; i++) {
      const wp = windPathRefs.current[i];
      if (!wp) continue;
      if (windVis < 0.01) {
        wp.setAttribute("stroke-opacity", "0");
        continue;
      }
      const cycle = ((a.windPhase * (1.05 + i * 0.22) + i * 0.37) % 1 + 1) % 1;
      const dashOffset = 140 - cycle * 220;
      const envelope = Math.sin(cycle * Math.PI);
      wp.setAttribute("stroke-dashoffset", dashOffset.toFixed(1));
      wp.setAttribute("stroke-opacity", (windVis * envelope * 0.36).toFixed(3));
    }

    // 8. Storm multi-path Lightning bolt + soft electric halo beneath front cloud
    if (boltGroupRef.current) {
      boltGroupRef.current.setAttribute(
        "transform",
        `translate(${(px * 4.8).toFixed(2)} ${(py * 2.4).toFixed(2)})`
      );
    }
    const boltOp = a.lightning > 0.3 ? flash : 0;
    const boltPath = LIGHTNING_BOLTS[a.boltVariant % LIGHTNING_BOLTS.length];
    if (boltGlowRef.current) {
      boltGlowRef.current.setAttribute("d", boltPath);
      boltGlowRef.current.setAttribute("opacity", (boltOp * 0.44).toFixed(3));
    }
    if (boltCoreRef.current) {
      boltCoreRef.current.setAttribute("d", boltPath);
      boltCoreRef.current.setAttribute("opacity", boltOp.toFixed(3));
    }

    // 9. NumberFlow Odometer per-digit temperature wheels + minus sign + metadata settle
    if (signSlotRef.current) {
      signSlotRef.current.style.width = `${Math.max(0, a.signWidth).toFixed(2)}px`;
      signSlotRef.current.style.opacity = clamp(a.signOpacity, 0, 1).toFixed(3);
    }
    for (let i = 0; i < TEMP_SLOT_COUNT; i++) {
      const s = a.digitSlots[i];
      const slotEl = digitSlotRefs.current[i];
      const stripEl = digitStripRefs.current[i];
      if (slotEl) {
        slotEl.style.width = `${Math.max(0, s.width).toFixed(2)}px`;
        slotEl.style.opacity = clamp(s.opacity, 0, 1).toFixed(3);
      }
      if (stripEl) {
        const wrapped = (((s.wheel % 10) + 10) % 10) + 10;
        stripEl.style.transform = `translate(0, ${(-wrapped * TEMP_CELL_H).toFixed(2)}px)`;
      }
    }
    if (metaGroupRef.current) {
      const roll = clamp(a.metaRoll, 0, 1.04);
      const metaY = a.metaDir * 4 * (1 - roll);
      const metaOp = clamp(0.35 + roll * 0.65, 0, 1);
      metaGroupRef.current.style.transform = `translate(0, ${metaY.toFixed(2)}px)`;
      metaGroupRef.current.style.opacity = metaOp.toFixed(3);
    }

    // 10. Bottom sliding active pill
    if (tabPillRef.current) {
      tabPillRef.current.style.transform = `translate(${a.pillX.toFixed(2)}px, 0)`;
      tabPillRef.current.style.width = `${Math.max(24, a.pillW).toFixed(2)}px`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!inViewRef.current && !reducedRef.current) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
      a.lastTime = now;

      const target = targetRecipeRef.current;

      if (reducedRef.current) {
        a.r = target.bgRgb[0];
        a.g = target.bgRgb[1];
        a.b = target.bgRgb[2];
        a.glowR = target.glowRgb[0];
        a.glowG = target.glowRgb[1];
        a.glowB = target.glowRgb[2];
        a.glowOp = target.glowOpacity;
        a.sun = target.sun;
        a.sunX = target.sunX;
        a.sunY = target.sunY;
        a.sunScale = target.sunScale;
        a.clouds = target.clouds;
        a.cloudDarkness = target.cloudDarkness;
        a.rain = target.rain;
        a.snow = target.snow;
        a.wind = target.wind;
        a.fog = target.fog;
        a.lightning = target.lightning;
        a.lightningPulse = target.lightning > 0.5 ? 0.65 : 0;
        a.parX = 0;
        a.parXVel = 0;
        a.targetParX = 0;
        a.parY = 0;
        a.parYVel = 0;
        a.targetParY = 0;
        for (let i = 0; i < TEMP_SLOT_COUNT; i++) {
          const s = a.digitSlots[i];
          s.wheel = s.targetWheel;
          s.wheelVel = 0;
          s.width = s.targetWidth;
          s.widthVel = 0;
          s.opacity = s.targetOpacity;
          s.opacityVel = 0;
        }
        a.signWidth = a.targetSignWidth;
        a.signWidthVel = 0;
        a.signOpacity = a.targetSignOpacity;
        a.signOpacityVel = 0;
        a.metaRoll = 1;
        a.metaRollVel = 0;
        a.pillX = a.targetPillX;
        a.pillXVel = 0;
        a.pillW = a.targetPillW;
        a.pillWVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.clock += dt;

      // Exponential smoothing for silky continuous weather morphing across all layers
      const blend = 1 - Math.exp(-5.4 * dt);
      a.r += (target.bgRgb[0] - a.r) * blend;
      a.g += (target.bgRgb[1] - a.g) * blend;
      a.b += (target.bgRgb[2] - a.b) * blend;
      a.glowR += (target.glowRgb[0] - a.glowR) * blend;
      a.glowG += (target.glowRgb[1] - a.glowG) * blend;
      a.glowB += (target.glowRgb[2] - a.glowB) * blend;
      a.glowOp += (target.glowOpacity - a.glowOp) * blend;
      a.sun += (target.sun - a.sun) * blend;
      a.sunX += (target.sunX - a.sunX) * blend;
      a.sunY += (target.sunY - a.sunY) * blend;
      a.sunScale += (target.sunScale - a.sunScale) * blend;
      a.clouds += (target.clouds - a.clouds) * blend;
      a.cloudDarkness += (target.cloudDarkness - a.cloudDarkness) * blend;
      a.rain += (target.rain - a.rain) * blend;
      a.snow += (target.snow - a.snow) * blend;
      a.wind += (target.wind - a.wind) * blend;
      a.fog += (target.fog - a.fog) * blend;
      a.lightning += (target.lightning - a.lightning) * blend;

      // Advance ambient drifts & particles smoothly
      a.cloudDrift += dt * (0.45 + a.wind * 1.15);
      a.windPhase += dt * (0.65 + a.wind * 0.75);

      if (a.rain > 0.01) {
        const speedBoost = 0.9 + a.wind * 0.45;
        for (let i = 0; i < RAIN_COUNT; i++) {
          a.rainPos[i] = (a.rainPos[i] + RAIN_SEEDS[i].speed * speedBoost * dt) % 88;
        }
      }

      if (a.snow > 0.01) {
        for (let i = 0; i < SNOW_COUNT; i++) {
          a.snowPos[i] = (a.snowPos[i] + SNOW_SEEDS[i].speed * dt) % 88;
        }
      }

      // Organic storm lightning with alternating bolt variants + authentic return-stroke double-flicker
      if (a.lightning > 0.5) {
        a.lightningCooldown -= dt;
        if (a.lightningCooldown <= 0) {
          a.lightningPulse = 1;
          if (!a.isReturnStroke) {
            a.boltVariant = (a.boltVariant + 1) % LIGHTNING_BOLTS.length;
            const shouldDouble = Math.floor(a.clock * 1.3) % 2 === 0;
            a.isReturnStroke = shouldDouble;
            a.lightningCooldown = shouldDouble ? 0.19 : 2.1 + ((a.clock * 1.7) % 1.3);
          } else {
            a.isReturnStroke = false;
            a.lightningCooldown = 2.2 + ((a.clock * 1.9) % 1.2);
          }
        }
      }
      a.lightningPulse = Math.max(0, a.lightningPulse - dt * 5.6);

      // Subtle 2nd-order spring pointer depth parallax
      [a.parX, a.parXVel] = stepSpring(a.parX, a.parXVel, a.targetParX, 140, 20, dt);
      [a.parY, a.parYVel] = stepSpring(a.parY, a.parYVel, a.targetParY, 140, 20, dt);

      // NumberFlow Odometer per-digit springs (ones snappier, tens/hundreds weightier)
      for (let i = 0; i < TEMP_SLOT_COUNT; i++) {
        const s = a.digitSlots[i];
        [s.wheel, s.wheelVel] = stepSpring(s.wheel, s.wheelVel, s.targetWheel, 160 + i * 24, 22 + i * 1.2, dt);
        [s.width, s.widthVel] = stepSpring(s.width, s.widthVel, s.targetWidth, 270, 26, dt);
        [s.opacity, s.opacityVel] = stepSpring(s.opacity, s.opacityVel, s.targetOpacity, 280, 26, dt);
      }

      [a.signWidth, a.signWidthVel] = stepSpring(a.signWidth, a.signWidthVel, a.targetSignWidth, 270, 26, dt);
      [a.signOpacity, a.signOpacityVel] = stepSpring(
        a.signOpacity,
        a.signOpacityVel,
        a.targetSignOpacity,
        280,
        26,
        dt
      );

      // Subtle spring settle for condition label & metric
      if (Math.abs(1 - a.metaRoll) > 0.001 || Math.abs(a.metaRollVel) > 0.001) {
        [a.metaRoll, a.metaRollVel] = stepSpring(a.metaRoll, a.metaRollVel, 1, 300, 28, dt);
      } else {
        a.metaRoll = 1;
        a.metaRollVel = 0;
      }

      // 2nd-order spring for active bottom tab pill
      [a.pillX, a.pillXVel] = stepSpring(a.pillX, a.pillXVel, a.targetPillX, 380, 28, dt);
      [a.pillW, a.pillWVel] = stepSpring(a.pillW, a.pillWVel, a.targetPillW, 380, 28, dt);

      paintAll();

      // Pause automatically if tab is hidden or card is offscreen to save battery
      if (document.hidden || !inViewRef.current) {
        a.rafId = 0;
        return;
      }
      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useEffect(() => {
    activeIdxRef.current = activeIdx;
    customAtmosphereRef.current = customAtmosphere;
    targetRecipeRef.current = resolveThemeRecipe(
      WEATHER_PRESETS[activeIdx],
      customAtmosphere,
      isDarkThemeRef.current
    );
  }, [activeIdx, customAtmosphere]);

  // Sync sky & cloud palette immediately with html.dark class (including View Transitions)
  useLayoutEffect(() => {
    const syncThemeSky = (snap: boolean) => {
      const isDark = document.documentElement.classList.contains("dark");
      isDarkThemeRef.current = isDark;
      const next = resolveThemeRecipe(
        WEATHER_PRESETS[activeIdxRef.current],
        customAtmosphereRef.current,
        isDark
      );
      targetRecipeRef.current = next;
      if (snap) {
        const a = animRef.current;
        a.r = next.bgRgb[0];
        a.g = next.bgRgb[1];
        a.b = next.bgRgb[2];
        a.glowR = next.glowRgb[0];
        a.glowG = next.glowRgb[1];
        a.glowB = next.glowRgb[2];
        a.glowOp = next.glowOpacity;
        paintAll();
      }
    };

    syncThemeSky(true);
    const mo = new MutationObserver(() => syncThemeSky(true));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, [paintAll]);

  useEffect(() => {
    if (reducedMotion) kickLoop();
  }, [reducedMotion, kickLoop]);

  useEffect(() => {
    if (!disabled) return;
    setLiveStatus("");
    animRef.current.targetParX = 0;
    animRef.current.targetParY = 0;
  }, [disabled]);

  // Measure font-exact glyph widths + initial active pill geometry & keep locked on resize
  useLayoutEffect(() => {
    const a = animRef.current;
    const measuredDigit = measureDigitRef.current?.getBoundingClientRect().width ?? 0;
    const measuredSign = measureSignRef.current?.getBoundingClientRect().width ?? 0;
    const digitW = measuredDigit > 8 ? measuredDigit : DEFAULT_DIGIT_W;
    const signW = measuredSign > 4 ? measuredSign : DEFAULT_SIGN_W;
    glyphMetricsRef.current = { digitW, signW };

    for (let i = 0; i < TEMP_SLOT_COUNT; i++) {
      const s = a.digitSlots[i];
      if (s.active) {
        s.width = digitW;
        s.targetWidth = digitW;
      }
    }
    if (a.tempValue < 0) {
      a.signWidth = signW;
      a.targetSignWidth = signW;
    }

    const syncPill = (snap: boolean) => {
      const btn = tabBtnRefs.current[activeIdxRef.current];
      if (!btn || btn.offsetWidth <= 0) return;
      a.targetPillX = btn.offsetLeft;
      a.targetPillW = btn.offsetWidth;
      if (snap) {
        a.pillX = btn.offsetLeft;
        a.pillXVel = 0;
        a.pillW = btn.offsetWidth;
        a.pillWVel = 0;
      }
    };
    syncPill(true);
    paintAll();
    kickLoop();

    const listEl = tabListRef.current;
    if (!listEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      syncPill(true);
      paintAll();
    });
    ro.observe(listEl);
    return () => ro.disconnect();
  }, [paintAll, kickLoop]);

  // Trigger per-digit NumberFlow Odometer roll & pill spring whenever weather/temperature changes
  useLayoutEffect(() => {
    const a = animRef.current;
    const btn = tabBtnRefs.current[activeIdx];
    if (btn && btn.offsetWidth > 0) {
      a.targetPillX = btn.offsetLeft;
      a.targetPillW = btn.offsetWidth;
    }
    if (a.tempValue !== displayTemp) {
      const dir: 1 | -1 = displayTemp >= a.tempValue ? 1 : -1;
      const { negative, digits } = decomposeTemp(displayTemp);
      const { digitW, signW } = glyphMetricsRef.current;

      for (let i = 0; i < TEMP_SLOT_COUNT; i++) {
        const s = a.digitSlots[i];
        const next = digits[i];
        if (!s.active && next.active) {
          s.active = true;
          s.digit = next.digit;
          s.wheel = reducedRef.current ? next.digit : next.digit - dir * 1.4;
          s.wheelVel = 0;
          s.targetWheel = next.digit;
          s.targetWidth = digitW;
          s.targetOpacity = 1;
        } else if (s.active && !next.active) {
          s.active = false;
          s.targetWheel = s.wheel + dir * 1.1;
          s.targetWidth = 0;
          s.targetOpacity = 0;
        } else if (s.active && next.active) {
          if (next.digit !== s.digit) {
            const currentDigit = ((Math.round(s.targetWheel) % 10) + 10) % 10;
            const forwardSteps = (((next.digit - currentDigit) % 10) + 10) % 10;
            const backwardSteps = (((currentDigit - next.digit) % 10) + 10) % 10;
            s.targetWheel = s.targetWheel + (dir > 0 ? forwardSteps : -backwardSteps);
            s.digit = next.digit;
          }
          s.targetWidth = digitW;
          s.targetOpacity = 1;
        }
      }

      a.targetSignWidth = negative ? signW : 0;
      a.targetSignOpacity = negative ? 1 : 0;
      a.tempValue = displayTemp;
      a.metaDir = dir;
      a.metaRoll = reducedRef.current ? 1 : 0;
      a.metaRollVel = 0;
    }
    if (WEATHER_PRESETS[activeIdx].id === "storm") {
      a.lightningCooldown = 0.42;
    }
    paintAll();
    kickLoop();
  }, [activeIdx, displayTemp, paintAll, kickLoop]);

  // Pause/resume ambient rAF loop cleanly on tab visibility and viewport intersection
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden && inViewRef.current) kickLoop();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const card = cardRef.current;
    let io: IntersectionObserver | null = null;
    if (card && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          inViewRef.current = entry.isIntersecting;
          if (entry.isIntersecting) {
            if (!document.hidden) kickLoop();
          } else {
            const a = animRef.current;
            if (a.rafId !== 0) {
              window.cancelAnimationFrame(a.rafId);
              a.rafId = 0;
            }
          }
        },
        { rootMargin: "80px 0px", threshold: 0 }
      );
      io.observe(card);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      io?.disconnect();
    };
  }, [kickLoop]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const selectIndex = useCallback(
    (nextIdx: number) => {
      const clamped = ((nextIdx % WEATHER_PRESETS.length) + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
      if (clamped === activeIdxRef.current) return;
      const nextPreset = WEATHER_PRESETS[clamped];
      if (weather === undefined) {
        setInternalIdx(clamped);
      }
      setLiveStatus(`${nextPreset.label}, ${nextPreset.temp} degrees, ${nextPreset.metric}`);
      onWeatherChangeRef.current?.(nextPreset.id);
    },
    [weather]
  );

  return (
    <div
      ref={cardRef}
      role="region"
      aria-label={`Weather atmosphere card showing ${displayLabel}, ${displayTemp} degrees`}
      onPointerMove={(e) => {
        if (disabled || reducedRef.current || e.pointerType === "touch") return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        animRef.current.targetParX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        animRef.current.targetParY = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      }}
      onPointerLeave={() => {
        animRef.current.targetParX = 0;
        animRef.current.targetParY = 0;
      }}
      className={`relative flex h-[178px] w-[266px] max-w-full flex-col justify-between overflow-hidden rounded-[20px] bg-[#2E7AD1] p-[14px] select-none dark:bg-[#231E19] ${className}`}
    >
      {/* Hidden font-exact glyph width probes for the temperature odometer */}
      <span
        ref={measureDigitRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute text-[38px] leading-none font-semibold tracking-[-0.03em] tabular-nums"
      >
        8
      </span>
      <span
        ref={measureSignRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute text-[38px] leading-none font-semibold tracking-[-0.03em] tabular-nums"
      >
        −
      </span>

      {/* Composable 60fps Atmospheric SVG Stage */}
      <svg
        viewBox="0 0 266 178"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          {/* Soft radial solar corona + warm disc */}
          <radialGradient id={sunCoronaGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FCD34D" stopOpacity="0.34" />
            <stop offset="42%" stopColor="#F5B951" stopOpacity="0.14" />
            <stop offset="76%" stopColor="#F5B951" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#F5B951" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={sunDiscGradId} cx="38%" cy="34%" r="68%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="68%" stopColor="#F5BC58" />
            <stop offset="100%" stopColor="#E5A23A" />
          </radialGradient>
          {/* Top-lit, bottom-shaded cloud gradients (lightning brightens bottom stop) */}
          <linearGradient id={backCloudGradId} x1="0" y1="0" x2="0" y2="1">
            <stop ref={backCloudTopStopRef} offset="0%" stopColor="rgb(96, 106, 120)" />
            <stop ref={backCloudBotStopRef} offset="100%" stopColor="rgb(68, 76, 90)" />
          </linearGradient>
          <linearGradient id={frontCloudGradId} x1="0" y1="0" x2="0" y2="1">
            <stop ref={frontCloudTopStopRef} offset="0%" stopColor="rgb(124, 134, 148)" />
            <stop ref={frontCloudBotStopRef} offset="100%" stopColor="rgb(82, 91, 106)" />
          </linearGradient>
          {/* Full-bleed atmospheric mist veil */}
          <linearGradient id={fogVeilGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DCE4EE" stopOpacity="0.03" />
            <stop offset="36%" stopColor="#D6E0EB" stopOpacity="0.18" />
            <stop offset="72%" stopColor="#CBD5E1" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.08" />
          </linearGradient>
          {/* Veiled sunlight diffusing through thick morning fog */}
          <radialGradient id={fogSunGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F1F5F9" stopOpacity="0.34" />
            <stop offset="46%" stopColor="#CBD5E1" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0" />
          </radialGradient>
          {/* Soft-topped undulating horizon mist banks */}
          <linearGradient id={fogWaveBackGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.24" />
            <stop offset="56%" stopColor="#CBD5E1" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={fogWaveFrontGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F1F5F9" stopOpacity="0.32" />
            <stop offset="52%" stopColor="#CBD5E1" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0" />
          </linearGradient>
          {/* Feathered volumetric mist plume (zero hard edges) */}
          <radialGradient id={fogPlumeGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F1F5F9" stopOpacity="0.34" />
            <stop offset="44%" stopColor="#CBD5E1" stopOpacity="0.15" />
            <stop offset="76%" stopColor="#CBD5E1" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle ref={skyGlowRef} cx="214" cy="42" r="88" fill="rgb(245, 185, 81)" fillOpacity="0.11" />

        <g ref={sunGroupRef} transform="translate(212 46) scale(1)" opacity="1">
          <circle ref={sunCoronaRef} cx="0" cy="0" r="44" fill={`url(#${sunCoronaGradId})`} />
          <circle cx="0" cy="0" r="14.5" fill={`url(#${sunDiscGradId})`} />
        </g>

        <g ref={windGroupRef} fill="none" stroke="#CBD5E1" strokeWidth="1.25" strokeLinecap="round">
          <path
            ref={(el) => {
              windPathRefs.current[0] = el;
            }}
            d="M 108 62 Q 148 58 196 62 Q 214 63 218 55"
            strokeDasharray="56 220"
            strokeDashoffset="140"
            strokeOpacity="0"
          />
          <path
            ref={(el) => {
              windPathRefs.current[1] = el;
            }}
            d="M 92 86 Q 146 82 212 86 Q 232 87 236 94"
            strokeDasharray="68 220"
            strokeDashoffset="140"
            strokeOpacity="0"
          />
          <path
            ref={(el) => {
              windPathRefs.current[2] = el;
            }}
            d="M 122 108 Q 166 104 224 108"
            strokeDasharray="48 220"
            strokeDashoffset="140"
            strokeOpacity="0"
          />
        </g>

        <g ref={rainGroupRef} stroke="#93C5FD" strokeWidth="1.2" strokeLinecap="round">
          {RAIN_SEEDS.map((_, idx) => (
            <line
              key={`rain-${idx}`}
              ref={(el) => {
                rainLineRefs.current[idx] = el;
              }}
              x1="0"
              y1="0"
              x2="0"
              y2="0"
              strokeOpacity="0"
            />
          ))}
        </g>

        <g ref={snowGroupRef} fill="#F1F5F9">
          {SNOW_SEEDS.map((seed, idx) => (
            <circle
              key={`snow-${idx}`}
              ref={(el) => {
                snowDotRefs.current[idx] = el;
              }}
              cx={seed.x}
              cy={50 + seed.yOffset}
              r={seed.radius}
              fillOpacity="0"
            />
          ))}
        </g>

        <g ref={boltGroupRef} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            ref={boltGlowRef}
            d={LIGHTNING_BOLTS[0]}
            stroke="#A5B4FC"
            strokeWidth="5.5"
            opacity="0"
          />
          <path
            ref={boltCoreRef}
            d={LIGHTNING_BOLTS[0]}
            stroke="#F8FAFC"
            strokeWidth="1.9"
            opacity="0"
          />
        </g>

        <g ref={backCloudRef} transform="translate(160 20)" opacity="0">
          <path
            d="M 14 30 H 78 A 11.5 11.5 0 0 0 77 8 A 16 16 0 0 0 47 2 A 14 14 0 0 0 21 10 A 11 11 0 0 0 14 30 Z"
            fill={`url(#${backCloudGradId})`}
          />
        </g>
        <g ref={frontCloudRef} transform="translate(174 29)" opacity="0">
          <path
            d="M 14 34 H 92 A 13 13 0 0 0 91 9 A 18 18 0 0 0 58 2 A 16 16 0 0 0 28 11 A 14 14 0 0 0 14 34 Z"
            fill={`url(#${frontCloudGradId})`}
          />
        </g>

        <g ref={fogLayerRef} opacity="0">
          <rect x="0" y="0" width="266" height="178" fill={`url(#${fogVeilGradId})`} />
          <circle ref={fogSunRef} cx="206" cy="42" r="56" fill={`url(#${fogSunGradId})`} />
          <path
            ref={fogWaveBackRef}
            d="M 0 76 C 66 56 133 90 200 70 C 233 60 250 70 266 76 C 332 56 399 90 466 70 C 499 60 516 70 532 76 L 532 178 L 0 178 Z"
            fill={`url(#${fogWaveBackGradId})`}
          />
          {FOG_PLUMES.map((plume, idx) => (
            <ellipse
              key={`plume-${idx}`}
              ref={(el) => {
                fogPlumeRefs.current[idx] = el;
              }}
              cx={plume.x0}
              cy={plume.y}
              rx={plume.rx}
              ry={plume.ry}
              fill={`url(#${fogPlumeGradId})`}
              fillOpacity={plume.alpha}
            />
          ))}
          <path
            ref={fogWaveFrontRef}
            d="M 0 104 C 72 86 142 118 210 96 C 238 87 252 96 266 104 C 338 86 408 118 476 96 C 504 87 518 96 532 104 L 532 178 L 0 178 Z"
            fill={`url(#${fogWaveFrontGradId})`}
          />
        </g>
      </svg>

      {/* Top-Left Editorial Readout (NumberFlow Odometer Temperature + Condition + Metric) */}
      <div className="relative z-10 flex flex-col items-start">
        <div
          aria-label={`${displayTemp} degrees`}
          className="flex h-[44px] items-center text-[38px] leading-none font-semibold tracking-[-0.03em] text-[#FAFAFA] tabular-nums [mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)]"
        >
          <span
            ref={signSlotRef}
            aria-hidden="true"
            className="inline-flex h-[44px] items-center justify-center overflow-hidden"
          >
            −
          </span>

          {TEMP_PLACES.map((place, slotIdx) => (
            <span
              key={place}
              ref={(el) => {
                digitSlotRefs.current[slotIdx] = el;
              }}
              aria-hidden="true"
              className="relative inline-block h-[44px] overflow-hidden"
            >
              <span
                ref={(el) => {
                  digitStripRefs.current[slotIdx] = el;
                }}
                className="flex flex-col items-center"
              >
                {WHEEL_DIGITS.map((digit, i) => (
                  <span
                    key={i}
                    className="flex h-[44px] w-full shrink-0 items-center justify-center leading-none"
                  >
                    {digit}
                  </span>
                ))}
              </span>
            </span>
          ))}

          <span aria-hidden="true" className="inline-flex h-[44px] items-center">
            °
          </span>
        </div>

        <div ref={metaGroupRef} className="">
          <div className="mt-[4px] text-[13px] leading-[1.25] font-semibold tracking-[-0.01em] text-[#F2F2F2]">
            {displayLabel}
          </div>
          <div className="mt-[2px] text-[11px] leading-none font-medium tracking-[-0.005em] text-white/85 tabular-nums dark:text-[#A2ACB8]">
            {displayMetric}
          </div>
        </div>
      </div>

      {/* Bottom 6-Preset Pure-Flat Selector Bar */}
      {showControls ? (
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Weather atmosphere presets"
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              onInteractRef.current?.();
              selectIndex(activeIdxRef.current + 1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              onInteractRef.current?.();
              selectIndex(activeIdxRef.current - 1);
            }
          }}
          className="relative z-10 grid h-[32px] w-full grid-cols-6 items-center rounded-full bg-black/20 p-[3px] dark:bg-black/30"
        >
          <span
            ref={tabPillRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full bg-white/[0.24] dark:bg-white/[0.16]"
          />
          {WEATHER_PRESETS.map((preset, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={preset.id}
                ref={(el) => {
                  tabBtnRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={preset.label}
                title={preset.label}
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  onInteractRef.current?.();
                  selectIndex(idx);
                }}
                className={`relative z-10 flex h-full items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-white/80 motion-reduce:transition-none ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                } ${
                  isActive
                    ? ACTIVE_ICON_TINT[preset.id]
                    : "text-white/75 [@media(hover:hover)]:hover:text-white dark:text-[#9099A4] dark:[@media(hover:hover)]:hover:text-[#E2E8F0]"
                }`}
              >
                <WeatherIcon id={preset.id} />
              </button>
            );
          })}
        </div>
      ) : null}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
