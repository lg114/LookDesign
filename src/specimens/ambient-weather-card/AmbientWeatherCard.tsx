"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Cloud, CloudFog, CloudLightning, CloudRain, Snowflake, Sun } from "lucide-react";

export type WeatherId = "clear" | "cloudy" | "rain" | "snow" | "fog" | "storm";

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

export interface AmbientWeatherCardProps {
  weather?: WeatherId;
  defaultWeather?: WeatherId;
  customAtmosphere?: Partial<WeatherAtmosphereRecipe>;
  temperature?: number;
  label?: string;
  metric?: string;
  showControls?: boolean;
  disabled?: boolean;
  onWeatherChange?: (next: WeatherId) => void;
  onInteract?: () => void;
  className?: string;
}

interface Spring { v: number; vel: number; t: number; }
interface DigitSlot { active: boolean; digit: number; wheel: Spring; width: Spring; opacity: Spring; }

const mkPreset = (id: WeatherId, label: string, temp: number, metric: string, recipe: WeatherAtmosphereRecipe): WeatherPreset =>
  ({ id, label, temp, metric, recipe });

export const WEATHER_PRESETS: readonly WeatherPreset[] = [
  mkPreset("clear", "Clear", 24, "Feels 23°", { bgRgb: [35, 30, 25], glowRgb: [245, 185, 81], glowOpacity: 0.11, sun: 1, sunX: 212, sunY: 46, sunScale: 1, clouds: 0, cloudDarkness: 0, rain: 0, snow: 0, wind: 0.1, fog: 0, lightning: 0 }),
  mkPreset("cloudy", "Cloudy", 19, "Clouds 68%", { bgRgb: [29, 33, 39], glowRgb: [148, 163, 184], glowOpacity: 0.08, sun: 0.62, sunX: 192, sunY: 36, sunScale: 0.84, clouds: 1, cloudDarkness: 0.18, rain: 0, snow: 0, wind: 0.25, fog: 0.08, lightning: 0 }),
  mkPreset("rain", "Rain", 14, "Rain 4 mm", { bgRgb: [23, 31, 41], glowRgb: [96, 165, 250], glowOpacity: 0.09, sun: 0, sunX: 186, sunY: 54, sunScale: 0.68, clouds: 1, cloudDarkness: 0.68, rain: 0.82, snow: 0, wind: 0.42, fog: 0.12, lightning: 0 }),
  mkPreset("snow", "Snow", -1, "Snow 2 cm", { bgRgb: [27, 34, 44], glowRgb: [224, 242, 254], glowOpacity: 0.1, sun: 0, sunX: 186, sunY: 54, sunScale: 0.68, clouds: 0.88, cloudDarkness: 0.32, rain: 0, snow: 1, wind: 0.22, fog: 0.2, lightning: 0 }),
  mkPreset("fog", "Fog", 13, "Vis 0.8 km", { bgRgb: [28, 32, 37], glowRgb: [216, 224, 234], glowOpacity: 0.14, sun: 0.08, sunX: 206, sunY: 42, sunScale: 0.88, clouds: 0.36, cloudDarkness: 0.28, rain: 0, snow: 0, wind: 0.12, fog: 1, lightning: 0 }),
  mkPreset("storm", "Storm", 12, "Gust 48 km/h", { bgRgb: [21, 24, 36], glowRgb: [165, 180, 252], glowOpacity: 0.1, sun: 0, sunX: 186, sunY: 54, sunScale: 0.65, clouds: 1, cloudDarkness: 1, rain: 1, snow: 0, wind: 1, fog: 0.15, lightning: 1 }),
];

const DAYTIME_SKY: Record<WeatherId, Pick<WeatherAtmosphereRecipe, "bgRgb" | "glowRgb" | "glowOpacity">> = {
  clear: { bgRgb: [46, 122, 209], glowRgb: [255, 248, 225], glowOpacity: 0.13 },
  cloudy: { bgRgb: [86, 111, 138], glowRgb: [236, 242, 250], glowOpacity: 0.11 },
  rain: { bgRgb: [64, 86, 112], glowRgb: [191, 219, 254], glowOpacity: 0.1 },
  snow: { bgRgb: [78, 108, 140], glowRgb: [240, 249, 255], glowOpacity: 0.11 },
  fog: { bgRgb: [94, 108, 122], glowRgb: [241, 245, 249], glowOpacity: 0.12 },
  storm: { bgRgb: [46, 56, 82], glowRgb: [165, 180, 252], glowOpacity: 0.1 },
};

const ACTIVE_TINT: Record<WeatherId, string> = {
  clear: "text-[#FCD34D]", cloudy: "text-[#F1F5F9]", rain: "text-[#93C5FD]",
  snow: "text-[#E0F2FE]", fog: "text-[#CBD5E1]", storm: "text-[#C7D2FE]",
};

const ICONS: Record<WeatherId, typeof Sun> = {
  clear: Sun, cloudy: Cloud, rain: CloudRain, snow: Snowflake, fog: CloudFog, storm: CloudLightning,
};

const SCALAR_KEYS = ["sun", "sunX", "sunY", "sunScale", "clouds", "cloudDarkness", "rain", "snow", "wind", "fog", "lightning"] as const;
const RAIN_COUNT = 16, SNOW_COUNT = 16, TEMP_CELL_H = 44, DEFAULT_DIGIT_W = 22, DEFAULT_SIGN_W = 14;
const TEMP_PLACES = [100, 10, 1] as const;
const WHEEL_DIGITS = Array.from({ length: 30 }, (_, i) => i % 10);

const RAIN_SEEDS = Array.from({ length: RAIN_COUNT }, (_, i) => {
  const d = i % 2 === 0 ? 1 : 0.68;
  return { x: 146 + ((i * 29) % 104), yOffset: (i * 21) % 88, speed: (132 + (i % 5) * 18) * d, len: (9.5 + (i % 3) * 2.5) * d, alpha: (0.3 + (i % 4) * 0.11) * d };
});

const SNOW_SEEDS = Array.from({ length: SNOW_COUNT }, (_, i) => {
  const n = i % 2 === 0;
  return { x: 142 + ((i * 31) % 110), yOffset: (i * 19) % 88, speed: n ? 24 + (i % 4) * 4 : 15 + (i % 3) * 3, radius: n ? 2.05 - (i % 3) * 0.22 : 1.3 + (i % 2) * 0.2, swayAmp: n ? 6.5 : 4.0, swayFreq: 1.4 + (i % 4) * 0.32, phase: i * 1.17, alpha: n ? 0.8 : 0.48 };
});

const LIGHTNING_BOLTS = [
  "M 206 58 L 195 79 L 204 79 L 191 105 M 199 79 L 208 92",
  "M 176 59 L 167 77 L 175 77 L 164 100 M 172 77 L 180 89",
  "M 226 57 L 217 77 L 225 77 L 213 102 M 221 77 L 230 89",
] as const;

const FOG_PLUMES = [
  { x0: 44, y: 66, rx: 102, ry: 30, speed: 12.5, dir: -1, alpha: 0.78, bobPhase: 0.2 },
  { x0: 214, y: 84, rx: 112, ry: 34, speed: 9.2, dir: 1, alpha: 0.92, bobPhase: 1.9 },
  { x0: 122, y: 108, rx: 94, ry: 27, speed: 15.0, dir: -1, alpha: 0.85, bobPhase: 3.4 },
  { x0: 290, y: 54, rx: 86, ry: 25, speed: 7.4, dir: 1, alpha: 0.62, bobPhase: 4.8 },
] as const;

const WIND_PATHS = [
  { d: "M 108 62 Q 148 58 196 62 Q 214 63 218 55", dash: "56 220" },
  { d: "M 92 86 Q 146 82 212 86 Q 232 87 236 94", dash: "68 220" },
  { d: "M 122 108 Q 166 104 224 108", dash: "48 220" },
] as const;

const CLOUD_STOPS = {
  back: [
    { d0: [96, 106, 120], d1: [48, 56, 74], l0: [226, 234, 246], l1: [88, 102, 124], f: [20, 24, 38] },
    { d0: [68, 76, 90], d1: [30, 36, 52], l0: [186, 200, 218], l1: [58, 70, 92], f: [56, 66, 96] },
  ],
  front: [
    { d0: [124, 134, 148], d1: [62, 72, 92], l0: [246, 250, 255], l1: [108, 122, 144], f: [28, 34, 52] },
    { d0: [82, 91, 106], d1: [38, 46, 66], l0: [206, 218, 234], l1: [70, 84, 108], f: [82, 96, 132] },
  ],
} as const;

const RADIAL_GRADS: readonly { id: string; cx: string; cy: string; r: string; stops: readonly [string, string, number?][] }[] = [
  { id: "sc", cx: "50%", cy: "50%", r: "50%", stops: [["0%", "#FCD34D", 0.34], ["42%", "#F5B951", 0.14], ["76%", "#F5B951", 0.03], ["100%", "#F5B951", 0]] },
  { id: "sd", cx: "38%", cy: "34%", r: "68%", stops: [["0%", "#FDE68A"], ["68%", "#F5BC58"], ["100%", "#E5A23A"]] },
  { id: "fs", cx: "50%", cy: "50%", r: "50%", stops: [["0%", "#F1F5F9", 0.34], ["46%", "#CBD5E1", 0.14], ["100%", "#CBD5E1", 0]] },
  { id: "fp", cx: "50%", cy: "50%", r: "50%", stops: [["0%", "#F1F5F9", 0.34], ["44%", "#CBD5E1", 0.15], ["76%", "#CBD5E1", 0.04], ["100%", "#CBD5E1", 0]] },
];

const LINEAR_GRADS: readonly { id: string; stops: readonly [string, string, number][] }[] = [
  { id: "fv", stops: [["0%", "#DCE4EE", 0.03], ["36%", "#D6E0EB", 0.18], ["72%", "#CBD5E1", 0.28], ["100%", "#94A3B8", 0.08]] },
  { id: "fwb", stops: [["0%", "#E2E8F0", 0.24], ["56%", "#CBD5E1", 0.11], ["100%", "#CBD5E1", 0]] },
  { id: "fwf", stops: [["0%", "#F1F5F9", 0.32], ["52%", "#CBD5E1", 0.15], ["100%", "#CBD5E1", 0]] },
];

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mkSp = (v: number): Spring => ({ v, vel: 0, t: v });
const snapSp = (sp: Spring, val = sp.t) => { sp.v = sp.t = val; sp.vel = 0; };
const stepSp = (sp: Spring, k: number, c: number, dt: number) => {
  sp.vel += ((sp.t - sp.v) * k - sp.vel * c) * dt;
  sp.v += sp.vel * dt;
};
const presetIndexOf = (id: WeatherId) => Math.max(0, WEATHER_PRESETS.findIndex((p) => p.id === id));

const resolveRecipe = (preset: WeatherPreset, custom: Partial<WeatherAtmosphereRecipe> | undefined, isDark: boolean): WeatherAtmosphereRecipe =>
  ({ ...preset.recipe, ...(isDark ? null : DAYTIME_SKY[preset.id]), ...custom });

const mixStop = (spec: Record<"d0" | "d1" | "l0" | "l1" | "f", readonly [number, number, number]>, isDark: boolean, dk: number, flash: number) => {
  const s0 = isDark ? spec.d0 : spec.l0, s1 = isDark ? spec.d1 : spec.l1;
  const ch = (i: number) => Math.round(clamp(lerp(s0[i], s1[i], dk) + flash * spec.f[i], 0, 255));
  return `rgb(${ch(0)}, ${ch(1)}, ${ch(2)})`;
};

const decomposeTemp = (temp: number) => {
  const abs = Math.abs(Math.round(temp));
  return {
    negative: temp < 0,
    digits: TEMP_PLACES.map((place, idx) => ({ active: idx === 2 || abs >= place, digit: Math.floor(abs / place) % 10 })),
  };
};

const createSlots = (temp: number, digitW: number): DigitSlot[] =>
  decomposeTemp(temp).digits.map(({ active, digit }) => ({
    active, digit, wheel: mkSp(digit), width: mkSp(active ? digitW : 0), opacity: mkSp(active ? 1 : 0),
  }));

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
  const gid = (s: string) => `${uid}-${s}`;

  const [internalIdx, setInternalIdx] = useState(() => presetIndexOf(defaultWeather));
  const activeIdx = weather !== undefined ? presetIndexOf(weather) : internalIdx;
  const [liveStatus, setLiveStatus] = useState("");

  const preset = WEATHER_PRESETS[activeIdx];
  const displayTemp = temperature ?? preset.temp;
  const displayLabel = label ?? preset.label;
  const displayMetric = metric ?? preset.metric;

  const dom = useRef({
    card: null as HTMLDivElement | null, skyGlow: null as SVGCircleElement | null,
    sunGroup: null as SVGGElement | null, sunCorona: null as SVGCircleElement | null,
    backCloud: null as SVGGElement | null, frontCloud: null as SVGGElement | null,
    backTop: null as SVGStopElement | null, backBot: null as SVGStopElement | null,
    frontTop: null as SVGStopElement | null, frontBot: null as SVGStopElement | null,
    rainGroup: null as SVGGElement | null, snowGroup: null as SVGGElement | null, windGroup: null as SVGGElement | null,
    rainLines: [] as Array<SVGLineElement | null>, snowDots: [] as Array<SVGCircleElement | null>,
    fogLayer: null as SVGGElement | null, fogSun: null as SVGCircleElement | null,
    fogWaveBack: null as SVGPathElement | null, fogWaveFront: null as SVGPathElement | null,
    fogPlumes: [] as Array<SVGEllipseElement | null>, windPaths: [] as Array<SVGPathElement | null>,
    boltGroup: null as SVGGElement | null, boltGlow: null as SVGPathElement | null, boltCore: null as SVGPathElement | null,
    tabList: null as HTMLDivElement | null, tabBtns: [] as Array<HTMLButtonElement | null>, tabPill: null as HTMLSpanElement | null,
    measureDigit: null as HTMLSpanElement | null, measureSign: null as HTMLSpanElement | null, signSlot: null as HTMLSpanElement | null,
    digitSlots: [] as Array<HTMLSpanElement | null>, digitStrips: [] as Array<HTMLSpanElement | null>, metaGroup: null as HTMLDivElement | null,
  });

  const initPreset = WEATHER_PRESETS[presetIndexOf(weather ?? defaultWeather)];
  const init = initPreset.recipe;
  const initTemp = temperature ?? initPreset.temp;

  const rt = useRef({
    reduced: false, isDark: true, inView: true, activeIdx, customAtmosphere,
    targetRecipe: { ...preset.recipe, ...customAtmosphere } as WeatherAtmosphereRecipe,
    onWeatherChange, onInteract, digitW: DEFAULT_DIGIT_W, signW: DEFAULT_SIGN_W,
  });

  const animRef = useRef({
    rafId: 0, lastTime: 0, clock: 0,
    bg: [...init.bgRgb] as [number, number, number],
    glow: [...init.glowRgb] as [number, number, number],
    glowOp: init.glowOpacity,
    sun: init.sun, sunX: init.sunX, sunY: init.sunY, sunScale: init.sunScale,
    clouds: init.clouds, cloudDarkness: init.cloudDarkness,
    rain: init.rain, snow: init.snow, wind: init.wind, fog: init.fog, lightning: init.lightning,
    cloudDrift: 0, windPhase: 0,
    rainPos: RAIN_SEEDS.map((s) => s.yOffset),
    snowPos: SNOW_SEEDS.map((s) => s.yOffset),
    lightningCooldown: 0.7, lightningPulse: 0, boltVariant: 0, isReturnStroke: false,
    parX: mkSp(0), parY: mkSp(0),
    tempValue: initTemp,
    digitSlots: createSlots(initTemp, DEFAULT_DIGIT_W),
    signW: mkSp(initTemp < 0 ? DEFAULT_SIGN_W : 0),
    signOp: mkSp(initTemp < 0 ? 1 : 0),
    metaRoll: mkSp(1), metaDir: 1 as 1 | -1,
    pillX: mkSp(3), pillW: mkSp(38),
  });

  useEffect(() => {
    rt.current.onWeatherChange = onWeatherChange;
    rt.current.onInteract = onInteract;
  }, [onWeatherChange, onInteract]);

  const paintAll = useCallback(() => {
    const a = animRef.current, d = dom.current, reduced = rt.current.reduced;
    const flash = clamp(a.lightningPulse, 0, 1);
    const px = a.parX.v, py = a.parY.v;

    if (d.card) {
      d.card.style.backgroundColor = `rgb(${Math.round(clamp(a.bg[0] + flash * 24, 0, 255))}, ${Math.round(clamp(a.bg[1] + flash * 28, 0, 255))}, ${Math.round(clamp(a.bg[2] + flash * 42, 0, 255))})`;
    }
    if (d.skyGlow) {
      d.skyGlow.setAttribute("cx", (214 - px * 2.4).toFixed(2));
      d.skyGlow.setAttribute("cy", (42 - py * 1.6).toFixed(2));
      d.skyGlow.setAttribute("fill", `rgb(${Math.round(clamp(a.glow[0], 0, 255))}, ${Math.round(clamp(a.glow[1], 0, 255))}, ${Math.round(clamp(a.glow[2], 0, 255))})`);
      d.skyGlow.setAttribute("fill-opacity", clamp(a.glowOp + flash * 0.1, 0, 0.26).toFixed(3));
    }
    if (d.sunGroup) {
      d.sunGroup.setAttribute("transform", `translate(${(a.sunX - px * 2.2).toFixed(2)} ${(a.sunY - py * 1.5).toFixed(2)}) scale(${a.sunScale.toFixed(3)})`);
      d.sunGroup.setAttribute("opacity", clamp(a.sun, 0, 1).toFixed(3));
    }
    if (d.sunCorona) d.sunCorona.setAttribute("r", (44 + (reduced ? 0 : Math.sin(a.clock * 1.65) * 3.6)).toFixed(2));

    const cloudOp = clamp(a.clouds, 0, 1), slide = (1 - cloudOp) * 26;
    const driftB = reduced ? 0 : Math.sin(a.cloudDrift * 0.42) * 4.2 + Math.sin(a.cloudDrift * 0.19 + 1.1) * 2.2;
    const driftF = reduced ? 0 : Math.cos(a.cloudDrift * 0.54) * 5.2 + Math.sin(a.cloudDrift * 0.27 + 2.4) * 2.4;
    if (d.backCloud) {
      d.backCloud.setAttribute("transform", `translate(${(134 + driftB + slide + px * 3.0).toFixed(2)} ${(20 + py * 1.8).toFixed(2)})`);
      d.backCloud.setAttribute("opacity", (cloudOp * 0.84).toFixed(3));
    }
    if (d.frontCloud) {
      d.frontCloud.setAttribute("transform", `translate(${(148 + driftF + slide * 1.15 + px * 5.0).toFixed(2)} ${(29 + py * 2.6).toFixed(2)})`);
      d.frontCloud.setAttribute("opacity", cloudOp.toFixed(3));
    }

    const dk = clamp(a.cloudDarkness, 0, 1), isDark = rt.current.isDark;
    if (d.backTop && d.backBot) {
      d.backTop.setAttribute("stop-color", mixStop(CLOUD_STOPS.back[0], isDark, dk, flash));
      d.backBot.setAttribute("stop-color", mixStop(CLOUD_STOPS.back[1], isDark, dk, flash));
    }
    if (d.frontTop && d.frontBot) {
      d.frontTop.setAttribute("stop-color", mixStop(CLOUD_STOPS.front[0], isDark, dk, flash));
      d.frontBot.setAttribute("stop-color", mixStop(CLOUD_STOPS.front[1], isDark, dk, flash));
    }

    if (d.rainGroup) d.rainGroup.setAttribute("transform", `translate(${(px * 4.2).toFixed(2)} ${(py * 2.2).toFixed(2)})`);
    const rainW = clamp(a.rain, 0, 1), slantDx = -(2.2 + a.wind * 4.4);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const line = d.rainLines[i];
      if (!line) continue;
      if (rainW < 0.01) { line.setAttribute("stroke-opacity", "0"); continue; }
      const s = RAIN_SEEDS[i], y = 54 + a.rainPos[i];
      const fade = clamp((y - 54) / 14, 0, 1) * clamp((142 - y) / 22, 0, 1);
      line.setAttribute("x1", s.x.toFixed(1));
      line.setAttribute("y1", y.toFixed(1));
      line.setAttribute("x2", (s.x + slantDx * (s.len / 10)).toFixed(1));
      line.setAttribute("y2", (y + s.len).toFixed(1));
      line.setAttribute("stroke-opacity", (s.alpha * rainW * fade).toFixed(3));
    }

    if (d.snowGroup) d.snowGroup.setAttribute("transform", `translate(${(px * 4.4).toFixed(2)} ${(py * 2.2).toFixed(2)})`);
    const snowW = clamp(a.snow, 0, 1);
    for (let i = 0; i < SNOW_COUNT; i++) {
      const dot = d.snowDots[i];
      if (!dot) continue;
      if (snowW < 0.01) { dot.setAttribute("fill-opacity", "0"); continue; }
      const s = SNOW_SEEDS[i], y = 50 + a.snowPos[i];
      const sway = reduced ? 0 : Math.sin(a.clock * s.swayFreq + s.phase) * s.swayAmp;
      const fade = clamp((y - 50) / 14, 0, 1) * clamp((138 - y) / 22, 0, 1);
      dot.setAttribute("cx", (s.x + sway).toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      dot.setAttribute("fill-opacity", (s.alpha * snowW * fade).toFixed(3));
    }

    const fogW = clamp(a.fog, 0, 1);
    if (d.fogLayer) {
      d.fogLayer.setAttribute("opacity", fogW.toFixed(3));
      d.fogLayer.setAttribute("transform", `translate(${(px * 5.6).toFixed(2)} ${(py * 2.4).toFixed(2)})`);
    }
    if (fogW > 0.005) {
      const ft = reduced ? 0 : a.clock;
      if (d.fogSun) d.fogSun.setAttribute("r", (56 + (reduced ? 0 : Math.sin(ft * 0.9) * 4)).toFixed(2));
      if (d.fogWaveBack) d.fogWaveBack.setAttribute("transform", `translate(${(-((ft * 11) % 266)).toFixed(2)} 0)`);
      if (d.fogWaveFront) d.fogWaveFront.setAttribute("transform", `translate(${(((ft * 16.5) % 266) - 266).toFixed(2)} 0)`);
      FOG_PLUMES.forEach((p, i) => {
        const el = d.fogPlumes[i];
        if (!el) return;
        const cx = ((((p.x0 + ft * p.speed * p.dir + 115) % 500) + 500) % 500) - 115;
        el.setAttribute("cx", cx.toFixed(1));
        el.setAttribute("cy", (p.y + (reduced ? 0 : Math.sin(ft * 0.55 + p.bobPhase) * 3.5)).toFixed(1));
        el.setAttribute("fill-opacity", p.alpha.toFixed(3));
      });
    }

    if (d.windGroup) d.windGroup.setAttribute("transform", `translate(${(px * 3.6).toFixed(2)} ${(py * 1.8).toFixed(2)})`);
    const windVis = clamp((a.wind - 0.55) / 0.45, 0, 1);
    for (let i = 0; i < WIND_PATHS.length; i++) {
      const wp = d.windPaths[i];
      if (!wp) continue;
      if (windVis < 0.01) { wp.setAttribute("stroke-opacity", "0"); continue; }
      const cycle = ((a.windPhase * (1.05 + i * 0.22) + i * 0.37) % 1 + 1) % 1;
      wp.setAttribute("stroke-dashoffset", (140 - cycle * 220).toFixed(1));
      wp.setAttribute("stroke-opacity", (windVis * Math.sin(cycle * Math.PI) * 0.36).toFixed(3));
    }

    if (d.boltGroup) d.boltGroup.setAttribute("transform", `translate(${(px * 4.8).toFixed(2)} ${(py * 2.4).toFixed(2)})`);
    const boltOp = a.lightning > 0.3 ? flash : 0;
    const boltPath = LIGHTNING_BOLTS[a.boltVariant % LIGHTNING_BOLTS.length];
    if (d.boltGlow) { d.boltGlow.setAttribute("d", boltPath); d.boltGlow.setAttribute("opacity", (boltOp * 0.44).toFixed(3)); }
    if (d.boltCore) { d.boltCore.setAttribute("d", boltPath); d.boltCore.setAttribute("opacity", boltOp.toFixed(3)); }

    if (d.signSlot) {
      d.signSlot.style.width = `${Math.max(0, a.signW.v).toFixed(2)}px`;
      d.signSlot.style.opacity = clamp(a.signOp.v, 0, 1).toFixed(3);
    }
    a.digitSlots.forEach((s, i) => {
      const slotEl = d.digitSlots[i], stripEl = d.digitStrips[i];
      if (slotEl) {
        slotEl.style.width = `${Math.max(0, s.width.v).toFixed(2)}px`;
        slotEl.style.opacity = clamp(s.opacity.v, 0, 1).toFixed(3);
      }
      if (stripEl) {
        stripEl.style.transform = `translate(0, ${(-((((s.wheel.v % 10) + 10) % 10) + 10) * TEMP_CELL_H).toFixed(2)}px)`;
      }
    });
    if (d.metaGroup) {
      const roll = clamp(a.metaRoll.v, 0, 1.04);
      d.metaGroup.style.transform = `translate(0, ${(a.metaDir * 4 * (1 - roll)).toFixed(2)}px)`;
      d.metaGroup.style.opacity = clamp(0.35 + roll * 0.65, 0, 1).toFixed(3);
    }
    if (d.tabPill) {
      d.tabPill.style.transform = `translate(${a.pillX.v.toFixed(2)}px, 0)`;
      d.tabPill.style.width = `${Math.max(24, a.pillW.v).toFixed(2)}px`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0 || (typeof document !== "undefined" && document.hidden)) return;
    if (!rt.current.inView && !rt.current.reduced) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
      a.lastTime = now;
      const target = rt.current.targetRecipe;

      if (rt.current.reduced) {
        for (let i = 0; i < 3; i++) { a.bg[i] = target.bgRgb[i]; a.glow[i] = target.glowRgb[i]; }
        a.glowOp = target.glowOpacity;
        for (const k of SCALAR_KEYS) a[k] = target[k];
        a.lightningPulse = target.lightning > 0.5 ? 0.65 : 0;
        snapSp(a.parX, 0); snapSp(a.parY, 0);
        for (const s of a.digitSlots) { snapSp(s.wheel); snapSp(s.width); snapSp(s.opacity); }
        snapSp(a.signW); snapSp(a.signOp); snapSp(a.metaRoll, 1); snapSp(a.pillX); snapSp(a.pillW);
        paintAll();
        a.rafId = 0;
        return;
      }

      a.clock += dt;
      const blend = 1 - Math.exp(-5.4 * dt);
      for (let i = 0; i < 3; i++) {
        a.bg[i] += (target.bgRgb[i] - a.bg[i]) * blend;
        a.glow[i] += (target.glowRgb[i] - a.glow[i]) * blend;
      }
      a.glowOp += (target.glowOpacity - a.glowOp) * blend;
      for (const k of SCALAR_KEYS) a[k] += (target[k] - a[k]) * blend;

      a.cloudDrift += dt * (0.45 + a.wind * 1.15);
      a.windPhase += dt * (0.65 + a.wind * 0.75);

      if (a.rain > 0.01) {
        const boost = 0.9 + a.wind * 0.45;
        for (let i = 0; i < RAIN_COUNT; i++) a.rainPos[i] = (a.rainPos[i] + RAIN_SEEDS[i].speed * boost * dt) % 88;
      }
      if (a.snow > 0.01) {
        for (let i = 0; i < SNOW_COUNT; i++) a.snowPos[i] = (a.snowPos[i] + SNOW_SEEDS[i].speed * dt) % 88;
      }

      if (a.lightning > 0.5) {
        a.lightningCooldown -= dt;
        if (a.lightningCooldown <= 0) {
          a.lightningPulse = 1;
          if (!a.isReturnStroke) {
            a.boltVariant = (a.boltVariant + 1) % LIGHTNING_BOLTS.length;
            const dbl = Math.floor(a.clock * 1.3) % 2 === 0;
            a.isReturnStroke = dbl;
            a.lightningCooldown = dbl ? 0.19 : 2.1 + ((a.clock * 1.7) % 1.3);
          } else {
            a.isReturnStroke = false;
            a.lightningCooldown = 2.2 + ((a.clock * 1.9) % 1.2);
          }
        }
      }
      a.lightningPulse = Math.max(0, a.lightningPulse - dt * 5.6);

      stepSp(a.parX, 140, 20, dt);
      stepSp(a.parY, 140, 20, dt);
      a.digitSlots.forEach((s, i) => {
        stepSp(s.wheel, 160 + i * 24, 22 + i * 1.2, dt);
        stepSp(s.width, 270, 26, dt);
        stepSp(s.opacity, 280, 26, dt);
      });
      stepSp(a.signW, 270, 26, dt);
      stepSp(a.signOp, 280, 26, dt);
      if (Math.abs(1 - a.metaRoll.v) > 0.001 || Math.abs(a.metaRoll.vel) > 0.001) stepSp(a.metaRoll, 300, 28, dt);
      else snapSp(a.metaRoll, 1);
      stepSp(a.pillX, 380, 28, dt);
      stepSp(a.pillW, 380, 28, dt);

      paintAll();
      if (document.hidden || !rt.current.inView) { a.rafId = 0; return; }
      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) kickLoop();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [kickLoop]);

  useEffect(() => {
    rt.current.activeIdx = activeIdx;
    rt.current.customAtmosphere = customAtmosphere;
    rt.current.targetRecipe = resolveRecipe(WEATHER_PRESETS[activeIdx], customAtmosphere, rt.current.isDark);
  }, [activeIdx, customAtmosphere]);

  useLayoutEffect(() => {
    const syncSky = () => {
      const isDark = document.documentElement.classList.contains("dark");
      rt.current.isDark = isDark;
      const next = resolveRecipe(WEATHER_PRESETS[rt.current.activeIdx], rt.current.customAtmosphere, isDark);
      rt.current.targetRecipe = next;
      const a = animRef.current;
      a.bg = [...next.bgRgb] as [number, number, number];
      a.glow = [...next.glowRgb] as [number, number, number];
      a.glowOp = next.glowOpacity;
      paintAll();
    };
    syncSky();
    const mo = new MutationObserver(syncSky);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, [paintAll]);

  useEffect(() => {
    if (!disabled) return;
    setLiveStatus("");
    animRef.current.parX.t = animRef.current.parY.t = 0;
  }, [disabled]);

  useLayoutEffect(() => {
    const a = animRef.current;
    const mD = dom.current.measureDigit?.getBoundingClientRect().width ?? 0;
    const mS = dom.current.measureSign?.getBoundingClientRect().width ?? 0;
    rt.current.digitW = mD > 8 ? mD : DEFAULT_DIGIT_W;
    rt.current.signW = mS > 4 ? mS : DEFAULT_SIGN_W;

    for (const s of a.digitSlots) if (s.active) snapSp(s.width, rt.current.digitW);
    if (a.tempValue < 0) snapSp(a.signW, rt.current.signW);

    const syncPill = () => {
      const btn = dom.current.tabBtns[rt.current.activeIdx];
      if (!btn || btn.offsetWidth <= 0) return;
      snapSp(a.pillX, btn.offsetLeft);
      snapSp(a.pillW, btn.offsetWidth);
    };
    syncPill();
    paintAll();
    kickLoop();

    const listEl = dom.current.tabList;
    if (!listEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { syncPill(); paintAll(); });
    ro.observe(listEl);
    return () => ro.disconnect();
  }, [paintAll, kickLoop]);

  useLayoutEffect(() => {
    const a = animRef.current;
    const btn = dom.current.tabBtns[activeIdx];
    if (btn && btn.offsetWidth > 0) { a.pillX.t = btn.offsetLeft; a.pillW.t = btn.offsetWidth; }

    if (a.tempValue !== displayTemp) {
      const dir: 1 | -1 = displayTemp >= a.tempValue ? 1 : -1;
      const { negative, digits } = decomposeTemp(displayTemp);
      const { digitW, signW, reduced } = rt.current;

      a.digitSlots.forEach((s, i) => {
        const next = digits[i];
        if (!s.active && next.active) {
          s.active = true; s.digit = next.digit;
          s.wheel.v = reduced ? next.digit : next.digit - dir * 1.4; s.wheel.vel = 0; s.wheel.t = next.digit;
          s.width.t = digitW; s.opacity.t = 1;
        } else if (s.active && !next.active) {
          s.active = false; s.wheel.t = s.wheel.v + dir * 1.1; s.width.t = 0; s.opacity.t = 0;
        } else if (s.active && next.active) {
          if (next.digit !== s.digit) {
            const cur = ((Math.round(s.wheel.t) % 10) + 10) % 10;
            const fwd = (((next.digit - cur) % 10) + 10) % 10;
            const bwd = (((cur - next.digit) % 10) + 10) % 10;
            s.wheel.t += dir > 0 ? fwd : -bwd;
            s.digit = next.digit;
          }
          s.width.t = digitW; s.opacity.t = 1;
        }
      });

      a.signW.t = negative ? signW : 0;
      a.signOp.t = negative ? 1 : 0;
      a.tempValue = displayTemp;
      a.metaDir = dir;
      a.metaRoll.v = reduced ? 1 : 0; a.metaRoll.vel = 0; a.metaRoll.t = 1;
    }
    if (WEATHER_PRESETS[activeIdx].id === "storm") a.lightningCooldown = 0.42;
    paintAll();
    kickLoop();
  }, [activeIdx, displayTemp, paintAll, kickLoop]);

  useEffect(() => {
    const onVis = () => { if (!document.hidden && rt.current.inView) kickLoop(); };
    document.addEventListener("visibilitychange", onVis);
    const card = dom.current.card;
    let io: IntersectionObserver | null = null;
    if (card && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          rt.current.inView = entry.isIntersecting;
          if (entry.isIntersecting) { if (!document.hidden) kickLoop(); }
          else if (animRef.current.rafId !== 0) { window.cancelAnimationFrame(animRef.current.rafId); animRef.current.rafId = 0; }
        },
        { rootMargin: "80px 0px", threshold: 0 }
      );
      io.observe(card);
    }
    const a = animRef.current;
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      io?.disconnect();
      if (a.rafId !== 0) { window.cancelAnimationFrame(a.rafId); a.rafId = 0; }
    };
  }, [kickLoop]);

  const selectIndex = useCallback(
    (nextIdx: number) => {
      const clamped = ((nextIdx % WEATHER_PRESETS.length) + WEATHER_PRESETS.length) % WEATHER_PRESETS.length;
      if (clamped === rt.current.activeIdx) return;
      const next = WEATHER_PRESETS[clamped];
      if (weather === undefined) setInternalIdx(clamped);
      setLiveStatus(`${next.label}, ${next.temp} degrees, ${next.metric}`);
      rt.current.onWeatherChange?.(next.id);
    },
    [weather]
  );

  const cardRectRef = useRef<DOMRect | null>(null);
  const probeCls = "pointer-events-none invisible absolute text-[38px] leading-none font-semibold tracking-[-0.03em] tabular-nums";

  return (
    <div
      ref={(el) => { dom.current.card = el; }}
      role="region"
      aria-label={`Weather atmosphere card showing ${displayLabel}, ${displayTemp} degrees`}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") cardRectRef.current = e.currentTarget.getBoundingClientRect();
      }}
      onPointerMove={(e) => {
        if (disabled || rt.current.reduced || e.pointerType === "touch") return;
        const rect = cardRectRef.current ?? (cardRectRef.current = e.currentTarget.getBoundingClientRect());
        if (rect.width <= 0 || rect.height <= 0) return;
        animRef.current.parX.t = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        animRef.current.parY.t = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      }}
      onPointerLeave={() => { cardRectRef.current = null; animRef.current.parX.t = animRef.current.parY.t = 0; }}
      onWheel={() => { cardRectRef.current = null; }}
      className={`relative flex h-[178px] w-[266px] max-w-full flex-col justify-between overflow-hidden rounded-[20px] bg-[#2E7AD1] p-[14px] select-none dark:bg-[#231E19] ${className}`}
    >
      <span ref={(el) => { dom.current.measureDigit = el; }} aria-hidden="true" className={probeCls}>8</span>
      <span ref={(el) => { dom.current.measureSign = el; }} aria-hidden="true" className={probeCls}>−</span>

      <svg viewBox="0 0 266 178" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
        <defs>
          {RADIAL_GRADS.map((g) => (
            <radialGradient key={g.id} id={gid(g.id)} cx={g.cx} cy={g.cy} r={g.r}>
              {g.stops.map(([o, c, op]) => <stop key={o} offset={o} stopColor={c} stopOpacity={op} />)}
            </radialGradient>
          ))}
          {LINEAR_GRADS.map((g) => (
            <linearGradient key={g.id} id={gid(g.id)} x1="0" y1="0" x2="0" y2="1">
              {g.stops.map(([o, c, op]) => <stop key={o} offset={o} stopColor={c} stopOpacity={op} />)}
            </linearGradient>
          ))}
          <linearGradient id={gid("cb")} x1="0" y1="0" x2="0" y2="1">
            <stop ref={(el) => { dom.current.backTop = el; }} offset="0%" stopColor="rgb(96, 106, 120)" />
            <stop ref={(el) => { dom.current.backBot = el; }} offset="100%" stopColor="rgb(68, 76, 90)" />
          </linearGradient>
          <linearGradient id={gid("cf")} x1="0" y1="0" x2="0" y2="1">
            <stop ref={(el) => { dom.current.frontTop = el; }} offset="0%" stopColor="rgb(124, 134, 148)" />
            <stop ref={(el) => { dom.current.frontBot = el; }} offset="100%" stopColor="rgb(82, 91, 106)" />
          </linearGradient>
        </defs>

        <circle ref={(el) => { dom.current.skyGlow = el; }} cx="214" cy="42" r="88" fill="rgb(245, 185, 81)" fillOpacity="0.11" />
        <g ref={(el) => { dom.current.sunGroup = el; }} transform="translate(212 46) scale(1)" opacity="1">
          <circle ref={(el) => { dom.current.sunCorona = el; }} cx="0" cy="0" r="44" fill={`url(#${gid("sc")})`} />
          <circle cx="0" cy="0" r="14.5" fill={`url(#${gid("sd")})`} />
        </g>
        <g ref={(el) => { dom.current.windGroup = el; }} fill="none" stroke="#CBD5E1" strokeWidth="1.25" strokeLinecap="round">
          {WIND_PATHS.map((wp, i) => <path key={i} ref={(el) => { dom.current.windPaths[i] = el; }} d={wp.d} strokeDasharray={wp.dash} strokeDashoffset="140" strokeOpacity="0" />)}
        </g>
        <g ref={(el) => { dom.current.rainGroup = el; }} stroke="#93C5FD" strokeWidth="1.2" strokeLinecap="round">
          {RAIN_SEEDS.map((_, i) => <line key={i} ref={(el) => { dom.current.rainLines[i] = el; }} x1="0" y1="0" x2="0" y2="0" strokeOpacity="0" />)}
        </g>
        <g ref={(el) => { dom.current.snowGroup = el; }} fill="#F1F5F9">
          {SNOW_SEEDS.map((s, i) => <circle key={i} ref={(el) => { dom.current.snowDots[i] = el; }} cx={s.x} cy={50 + s.yOffset} r={s.radius} fillOpacity="0" />)}
        </g>
        <g ref={(el) => { dom.current.boltGroup = el; }} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path ref={(el) => { dom.current.boltGlow = el; }} d={LIGHTNING_BOLTS[0]} stroke="#A5B4FC" strokeWidth="5.5" opacity="0" />
          <path ref={(el) => { dom.current.boltCore = el; }} d={LIGHTNING_BOLTS[0]} stroke="#F8FAFC" strokeWidth="1.9" opacity="0" />
        </g>
        <g ref={(el) => { dom.current.backCloud = el; }} transform="translate(160 20)" opacity="0">
          <path d="M 14 30 H 78 A 11.5 11.5 0 0 0 77 8 A 16 16 0 0 0 47 2 A 14 14 0 0 0 21 10 A 11 11 0 0 0 14 30 Z" fill={`url(#${gid("cb")})`} />
        </g>
        <g ref={(el) => { dom.current.frontCloud = el; }} transform="translate(174 29)" opacity="0">
          <path d="M 14 34 H 92 A 13 13 0 0 0 91 9 A 18 18 0 0 0 58 2 A 16 16 0 0 0 28 11 A 14 14 0 0 0 14 34 Z" fill={`url(#${gid("cf")})`} />
        </g>
        <g ref={(el) => { dom.current.fogLayer = el; }} opacity="0">
          <rect x="0" y="0" width="266" height="178" fill={`url(#${gid("fv")})`} />
          <circle ref={(el) => { dom.current.fogSun = el; }} cx="206" cy="42" r="56" fill={`url(#${gid("fs")})`} />
          <path ref={(el) => { dom.current.fogWaveBack = el; }} d="M 0 76 C 66 56 133 90 200 70 C 233 60 250 70 266 76 C 332 56 399 90 466 70 C 499 60 516 70 532 76 L 532 178 L 0 178 Z" fill={`url(#${gid("fwb")})`} />
          {FOG_PLUMES.map((p, i) => <ellipse key={i} ref={(el) => { dom.current.fogPlumes[i] = el; }} cx={p.x0} cy={p.y} rx={p.rx} ry={p.ry} fill={`url(#${gid("fp")})`} fillOpacity={p.alpha} />)}
          <path ref={(el) => { dom.current.fogWaveFront = el; }} d="M 0 104 C 72 86 142 118 210 96 C 238 87 252 96 266 104 C 338 86 408 118 476 96 C 504 87 518 96 532 104 L 532 178 L 0 178 Z" fill={`url(#${gid("fwf")})`} />
        </g>
      </svg>

      <div className="relative z-10 flex flex-col items-start">
        <div
          aria-label={`${displayTemp} degrees`}
          className="flex h-[44px] items-center text-[38px] leading-none font-semibold tracking-[-0.03em] text-[#FAFAFA] tabular-nums [mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)]"
        >
          <span ref={(el) => { dom.current.signSlot = el; }} aria-hidden="true" className="inline-flex h-[44px] items-center justify-center overflow-hidden">−</span>
          {TEMP_PLACES.map((place, slotIdx) => (
            <span key={place} ref={(el) => { dom.current.digitSlots[slotIdx] = el; }} aria-hidden="true" className="relative inline-block h-[44px] overflow-hidden">
              <span ref={(el) => { dom.current.digitStrips[slotIdx] = el; }} className="flex flex-col items-center">
                {WHEEL_DIGITS.map((digit, i) => <span key={i} className="flex h-[44px] w-full shrink-0 items-center justify-center leading-none">{digit}</span>)}
              </span>
            </span>
          ))}
          <span aria-hidden="true" className="inline-flex h-[44px] items-center">°</span>
        </div>

        <div ref={(el) => { dom.current.metaGroup = el; }}>
          <div className="mt-[4px] text-[13px] leading-[1.25] font-semibold tracking-[-0.01em] text-[#F2F2F2]">{displayLabel}</div>
          <div className="mt-[2px] text-[11px] leading-none font-medium tracking-[-0.005em] text-white/85 tabular-nums dark:text-[#A2ACB8]">{displayMetric}</div>
        </div>
      </div>

      {showControls && (
        <div
          ref={(el) => { dom.current.tabList = el; }}
          role="tablist"
          aria-label="Weather atmosphere presets"
          onKeyDown={(e) => {
            if (disabled || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
            e.preventDefault();
            rt.current.onInteract?.();
            selectIndex(rt.current.activeIdx + (e.key === "ArrowRight" ? 1 : -1));
          }}
          className="relative z-10 grid h-[32px] w-full grid-cols-6 items-center rounded-full bg-black/20 p-[3px] dark:bg-black/30"
        >
          <span ref={(el) => { dom.current.tabPill = el; }} aria-hidden="true" className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full bg-white/[0.24] dark:bg-white/[0.16]" />
          {WEATHER_PRESETS.map((p, idx) => {
            const isActive = idx === activeIdx;
            const Icon = ICONS[p.id];
            return (
              <button
                key={p.id}
                ref={(el) => { dom.current.tabBtns[idx] = el; }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={p.label}
                title={p.label}
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  rt.current.onInteract?.();
                  selectIndex(idx);
                }}
                className={`relative z-10 flex h-full items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-white/80 motion-reduce:transition-none ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                } ${
                  isActive
                    ? ACTIVE_TINT[p.id]
                    : "text-white/75 [@media(hover:hover)]:hover:text-white dark:text-[#9099A4] dark:[@media(hover:hover)]:hover:text-[#E2E8F0]"
                }`}
              >
                <Icon className="h-[13.5px] w-[13.5px]" strokeWidth={2.1} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
