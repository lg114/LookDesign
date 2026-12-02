import type { FilterCategory } from "@/lib/i18n";

export type SpecimenVisualId =
  | "kyoto-entrance"
  | "launch-delay"
  | "ai-dot-matrix"
  | "tangerine-arc"
  | "four-series-scroll"
  | "toast-notification"
  | "loading-four-states"
  | "holo-3d-card"
  | "card-delete-exit"
  | "cloud-bubbles"
  | "shockwave-ring"
  | "library-continuity";

export interface DesignTokenSwatch {
  name: string;
  hex: string;
}

export interface SpecimenControl {
  key: string;
  labelZh: string;
  labelEn: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface Specimen {
  id: string;
  slug: string;
  visualId: SpecimenVisualId;
  titleZh: string;
  titleEn: string;
  categories: Exclude<FilterCategory, "all">[];
  /** Natural width / height ratio used by row-first JS masonry & CSS aspect-ratio */
  aspectRatio: number;
  hasVideo: boolean;
  /** Representative poster keyframe in [0, 1], never a blank black frame */
  posterProgress: number;
  /** Loop duration in milliseconds at 1x speed */
  durationMs: number;
  views: number;
  likes: number;
  /** Optional front-face live motion controls (omit when none exist — never render an empty bar) */
  controls?: SpecimenControl[];
  tokens?: DesignTokenSwatch[];
  typographyMeta?: string;
  layoutMeta?: string;
  cli?: string;
  skillMd?: string;
  designNotesZh?: string[];
  designNotesEn?: string[];
}

export const SPECIMENS: Specimen[] = [
  {
    id: "LD-001",
    slug: "refined-element-entrance",
    visualId: "kyoto-entrance",
    titleZh: "让元素的入场更精致",
    titleEn: "Refining Element Entrance Choreography",
    categories: ["motion"],
    aspectRatio: 1.32,
    hasVideo: true,
    posterProgress: 0.52,
    durationMs: 4200,
    views: 783,
    likes: 11,
    controls: [
      { key: "travel", labelZh: "位移", labelEn: "Travel", min: 2, max: 24, step: 1, defaultValue: 10, unit: "px" },
      { key: "blur", labelZh: "模糊", labelEn: "Blur", min: 0, max: 8, step: 0.5, defaultValue: 3, unit: "px" },
      { key: "speed", labelZh: "速率", labelEn: "Speed", min: 0.5, max: 2, step: 0.25, defaultValue: 1, unit: "×" },
    ],
    tokens: [
      { name: "Paper", hex: "#FFFFFF" },
      { name: "Ink", hex: "#141518" },
      { name: "Sky Wash", hex: "#7FA5D9" },
      { name: "Cursor", hex: "#1B8BFF" },
    ],
    typographyMeta: "Newsreader + Inter / 1.55 line-height",
    layoutMeta: "Centered Reading Sheet / 12px stagger",
    cli: "npx lookdesign add refined-element-entrance",
    skillMd: `# Refined Element Entrance

## Core Motion Grammar
- Never slide elements from > 16px; cap vertical travel to \`8px–12px\` with \`filter: blur(4px) → 0\`.
- Stagger sibling paragraphs by \`45ms\` max so the sequence reads as one breath rather than a queue.
- Use \`cubic-bezier(0.22, 1, 0.36, 1)\` for crisp deceleration without overshoot.

## Layout & Surface Constraints
- Floating reading sheet sits over atmospheric backdrop with \`1px solid rgba(255,255,255,0.65)\`.
- Reserve micro-pill switcher at top center; keep body measure under \`62ch\`.
- Honor \`prefers-reduced-motion: reduce\` by collapsing travel to pure opacity fade.`,
    designNotesZh: [
      "入场位移控制在 8–12px，搭配极轻微的 4px 模糊消散，避免生硬弹出。",
      "相邻文本块采用 45ms 紧凑错峰，形成一次呼吸般的节奏而非机械排队。",
      "顶部悬浮胶囊导航保持独立层级，不随正文入场重绘。",
    ],
    designNotesEn: [
      "Cap vertical travel to 8–12px paired with a 4px blur dissolve for optical softness.",
      "Stagger sibling text blocks at 45ms so the sheet reads as a single orchestrated reveal.",
      "Keep the floating top mode switcher anchored independently of content transitions.",
    ],
  },
  {
    id: "LD-002",
    slug: "humane-hover-intent-delay",
    visualId: "launch-delay",
    titleZh: "选用正确的延时，让你的悬停与切换更加人性化",
    titleEn: "Intentional Hover Delays for Humane Switching",
    categories: ["motion"],
    aspectRatio: 0.82,
    hasVideo: true,
    posterProgress: 0.62,
    durationMs: 4600,
    views: 6823,
    likes: 110,
    controls: [
      { key: "delay", labelZh: "意图延时", labelEn: "Delay", min: 0, max: 360, step: 20, defaultValue: 180, unit: "ms" },
      { key: "speed", labelZh: "速率", labelEn: "Speed", min: 0.5, max: 2, step: 0.25, defaultValue: 1, unit: "×" },
    ],
    tokens: [
      { name: "Doc Paper", hex: "#FFFFFF" },
      { name: "Sidebar", hex: "#F7F6F3" },
      { name: "Warm Sand", hex: "#E5C6A8" },
      { name: "Accent", hex: "#2563EB" },
    ],
    typographyMeta: "Inter / 13px Sidebar + 14px Doc",
    layoutMeta: "2-Pane Split / 210px Rail + Doc",
    cli: "npx lookdesign add humane-hover-intent-delay",
    skillMd: `# Humane Hover Intent Delay

## Timing Rules
- Open first tooltip / preview after \`180ms\` intent delay to prevent accidental flicker while crossing the viewport.
- Once one popover is open, drop sibling switch delay to \`0ms\` for \`350ms\` (warm-group window).
- Apply a \`120ms\` close grace period so diagonal pointer movement into the popover never dismisses it.

## Interface Restraint
- Keep active toolbar controls quiet until pointer settles; avoid spring bounce on utility popovers.
- Maintain left-aligned sidebar tree with \`28px\` hit targets and clear active pill.`,
    designNotesZh: [
      "首次悬停触发设置 180ms 意图延时，过滤鼠标快速划过产生的误触闪烁。",
      "同组工具栏在 350ms 温热窗口内切换延时归零，保证连续浏览跟手。",
      "浮层移出保留 120ms 缓冲，允许斜向移入操作区而不误关。",
    ],
    designNotesEn: [
      "Delay initial popover open by 180ms to filter out accidental cursor fly-bys.",
      "Drop switch delay to 0ms inside a 350ms warm-group window for crisp sibling scanning.",
      "Add a 120ms close grace period to support diagonal pointer travel.",
    ],
  },
  {
    id: "LD-003",
    slug: "ai-dot-matrix-generation",
    visualId: "ai-dot-matrix",
    titleZh: "AI 生图的点阵等待与出图动效",
    titleEn: "Dot-Matrix Waiting & Reveal for AI Generation",
    categories: ["component", "motion"],
    aspectRatio: 0.98,
    hasVideo: true,
    posterProgress: 0.44,
    durationMs: 4000,
    views: 11400,
    likes: 161,
    controls: [
      { key: "speed", labelZh: "波速", labelEn: "Speed", min: 0.4, max: 2.2, step: 0.2, defaultValue: 1, unit: "×" },
      { key: "contrast", labelZh: "锐度", labelEn: "Contrast", min: 1, max: 4, step: 0.2, defaultValue: 2.2 },
    ],
    tokens: [
      { name: "Void", hex: "#08080A" },
      { name: "Cell", hex: "#121316" },
      { name: "Dot Peak", hex: "#E4E6EB" },
      { name: "Dot Rest", hex: "#2A2C32" },
    ],
    typographyMeta: "IBM Plex Mono / 11px Matrix Labels",
    layoutMeta: "3×3 Matrix Grid / 1px Hairlines",
    cli: "npx lookdesign add ai-dot-matrix-generation",
    skillMd: `# AI Dot-Matrix Generation Loader

## Visual System
- Render a calibrated 7×7 dot lattice inside \`#0C0D10\` tiles framed by \`1px solid rgba(255,255,255,0.08)\`.
- Drive opacity waves with deterministic phase patterns (Radial, Sweep, Spiral, Scanline) instead of random noise.
- Never use rainbow gradients or glowing neon rings on darkroom AI loaders.

## Transition to Output
- Morph active matrix luminance directly into the generated image's exposure reveal over \`320ms\`.`,
    designNotesZh: [
      "以 7×7 精密点阵替代廉价旋转菊花，直观传递「像素正在收敛生成」的心智模型。",
      "九宫格并列展示 9 种确定性相位波形（径向、扫频、螺旋等），克制纯黑白灰阶。",
      "纯黑卡片必须配 1px rgba(255,255,255,0.08) 极细描边，防止融入暗房背景。",
    ],
    designNotesEn: [
      "Replace generic spinners with a 7×7 dot lattice that signals progressive pixel convergence.",
      "Compare nine deterministic wave phases in strict monochrome luminance.",
      "Frame dark tiles with 1px rgba(255,255,255,0.08) hairlines so edges hold on #000.",
    ],
  },
  {
    id: "LD-004",
    slug: "tangerine-depth-ring-cards",
    visualId: "tangerine-arc",
    titleZh: "景深环形卡片与流体渐变",
    titleEn: "Depth-Arc Carousel & Fluid Gradient Cards",
    categories: ["component", "motion"],
    aspectRatio: 1.24,
    hasVideo: true,
    posterProgress: 0.5,
    durationMs: 4800,
    views: 8025,
    likes: 106,
    controls: [
      { key: "arc", labelZh: "弧度", labelEn: "Arc", min: 6, max: 30, step: 2, defaultValue: 18, unit: "°" },
      { key: "depth", labelZh: "景深", labelEn: "Depth", min: 8, max: 52, step: 4, defaultValue: 28, unit: "px" },
      { key: "speed", labelZh: "速率", labelEn: "Speed", min: 0.5, max: 2, step: 0.25, defaultValue: 1, unit: "×" },
    ],
    tokens: [
      { name: "Gallery White", hex: "#FAFAFA" },
      { name: "Coral", hex: "#FF6B57" },
      { name: "Violet Mist", hex: "#B794F4" },
      { name: "Aqua", hex: "#28B8C8" },
    ],
    typographyMeta: "Archivo / 13px Centered Index",
    layoutMeta: "Perspective Arc / 5 Visible Cards",
    cli: "npx lookdesign add tangerine-depth-ring-cards",
    skillMd: `# Depth-Arc Fluid Gradient Carousel

## 3D Geometry
- Distribute cards along a shallow cylindrical arc (\`perspective: 1100px\`, \`rotateY\` from \`-28deg\` to \`+28deg\`).
- Scale edge cards down slightly (\`0.88\`) and push along \`translateZ(-48px)\` to establish natural optical depth.
- Keep surrounding stage pure gallery white (\`#FAFAFA\`) so multi-hue fluid mesh cards never fight the background.

## Interaction
- Couple horizontal pointer/wheel delta to spring-damped arc rotation with subtle parallax inside each gradient mesh.`,
    designNotesZh: [
      "采用浅弧圆柱景深（-28° 到 +28°），兼顾纵深层次与每张卡片色彩的完整可读性。",
      "外部舞台保持绝对纯净的画廊白，把全部色彩饱和度让给流体渐变卡片。",
      "底部仅保留极小字号的系列名称与版本编号，零多余按钮。",
    ],
    designNotesEn: [
      "Arrange cards along a gentle cylindrical arc (-28° to +28°) for depth without distortion.",
      "Keep the outer stage pure white so rich multi-hue gradients remain the sole focal point.",
      "Anchor the composition with a single quiet title below the arc.",
    ],
  },
  {
    id: "LD-005",
    slug: "scroll-driven-five-cards",
    visualId: "four-series-scroll",
    titleZh: "滚动驱动的五种卡片交互",
    titleEn: "Five Scroll-Driven Editorial Card Interactions",
    categories: ["component", "motion"],
    aspectRatio: 0.88,
    hasVideo: true,
    posterProgress: 0.56,
    durationMs: 4400,
    views: 4384,
    likes: 82,
    controls: [
      { key: "zoom", labelZh: "缩放", labelEn: "Scale", min: 0.04, max: 0.28, step: 0.02, defaultValue: 0.14 },
      { key: "parallax", labelZh: "视差", labelEn: "Parallax", min: 0, max: 20, step: 2, defaultValue: 8, unit: "px" },
    ],
    tokens: [
      { name: "Newsprint", hex: "#ECECE7" },
      { name: "Ink Black", hex: "#0E0F11" },
      { name: "Pine Blue", hex: "#355C7D" },
      { name: "Warm Ash", hex: "#C8C6BE" },
    ],
    typographyMeta: "Playfair Display + Archivo / Tight Tracking",
    layoutMeta: "Asymmetric Editorial Split / 0px Inner Rules",
    cli: "npx lookdesign add scroll-driven-five-cards",
    skillMd: `# Scroll-Driven Editorial Card Interactions

## Editorial Composition
- Pair oversized masthead serif typography (\`-0.04em\` tracking) with disciplined hairline rules and full-bleed photography.
- Bind vertical scroll progress directly to card clip-path inset, subtle image scale (\`1.08 → 1.0\`), and sticky masthead compression.
- Avoid synthetic bounce; scroll-linked motion must feel 1:1 scrubbed with zero lag.`,
    designNotesZh: [
      "超大号紧字距杂志报头与精细摄影裁切并置，滚动时触发图片缩放与视差揭幕。",
      "滚动驱动动效严格遵循 1:1 跟手映射，不额外叠加弹簧延迟。",
      "右下角悬浮极小滚动进度指示器，不遮挡主视觉主体。",
    ],
    designNotesEn: [
      "Juxtapose oversized tight-tracked editorial display type with crisp cropped photography.",
      "Bind scroll progress 1:1 to image scale and clip-path reveal with zero synthetic lag.",
      "Keep scroll telemetry tucked in a minimal corner pill.",
    ],
  },
  {
    id: "LD-006",
    slug: "toast-vs-notification-guide",
    visualId: "toast-notification",
    titleZh: "Toast 和 Notification 怎么选",
    titleEn: "Choosing Between Toast and Notification Patterns",
    categories: ["component"],
    aspectRatio: 0.85,
    hasVideo: true,
    posterProgress: 0.65,
    durationMs: 4200,
    views: 6771,
    likes: 103,
    tokens: [
      { name: "App Surface", hex: "#FFFFFF" },
      { name: "Muted Rail", hex: "#F5F6F8" },
      { name: "Status Green", hex: "#16A34A" },
      { name: "Ink", hex: "#18181B" },
    ],
    typographyMeta: "Inter / 13px Dense Task Table",
    layoutMeta: "Workspace Shell + Bottom-Right Stack",
    cli: "npx lookdesign add toast-vs-notification-guide",
    skillMd: `# Toast vs Notification Decision Rules

## Pattern Selection
- Use **Toast** for transient, non-blocking confirmations (\`Saved\`, \`Link copied\`) that auto-dismiss in \`2.5s–4s\` and never require complex input.
- Use **Notification Center / Banner** for asynchronous events, failures, or actions that must persist after the user looks away.
- Stack at most 3 visible toasts with depth compression (\`scale(0.94)\`, \`translateY(-8px)\`) on background items.`,
    designNotesZh: [
      "瞬时确认（已保存、已复制）用右下角可堆叠 Toast，2.5–4 秒自动收起。",
      "异步协作与异常提醒进持久通知中心，绝不用 Toast 承载关键报错。",
      "堆叠态对底层 Toast 做 0.94 缩放与轻微位移压缩，悬停时再顺滑展开。",
    ],
    designNotesEn: [
      "Reserve auto-dismissing bottom-right toasts strictly for brief confirmations.",
      "Route async team updates and actionable errors to a persistent notification feed.",
      "Compress stacked background toasts cleanly and fan them out on hover.",
    ],
  },
  {
    id: "LD-007",
    slug: "four-loading-states-matrix",
    visualId: "loading-four-states",
    titleZh: "四种等待状态的选型与体验",
    titleEn: "Selecting Across Four Loading State Archetypes",
    categories: ["component", "motion"],
    aspectRatio: 0.86,
    hasVideo: true,
    posterProgress: 0.48,
    durationMs: 4500,
    views: 10200,
    likes: 192,
    tokens: [
      { name: "Canvas", hex: "#FFFFFF" },
      { name: "Shimmer", hex: "#E5E7EB" },
      { name: "Sky Frame", hex: "#8BBCE6" },
      { name: "Progress", hex: "#2563EB" },
    ],
    typographyMeta: "Inter / Tabular Task Rows",
    layoutMeta: "Desktop Window / Top Progress + Inline Skeleton",
    cli: "npx lookdesign add four-loading-states-matrix",
    skillMd: `# Four Loading State Archetypes

## Latency Thresholds
- \`< 200ms\`: Show **nothing** (avoid flash of spinner).
- \`200ms – 1.2s\`: Use **subtle inline indicator** or top hairline progress bar without blocking layout.
- \`1.2s – 4s\`: Render **geometry-matched skeletons** locked to final row heights (\`CLS = 0\`).
- \`> 4s\`: Provide **determinate stage feedback** with clear step labels and cancelability.`,
    designNotesZh: [
      "按等待时长精准分级：<200ms 静默不闪、200ms–1.2s 顶部细进度条、>1.2s 几何等高骨架屏。",
      "骨架屏严格对齐最终列表行高与头像尺寸，彻底消除数据到达后的页面跳动。",
      "长耗时任务展示明确阶段文字，降低等待焦虑。",
    ],
    designNotesEn: [
      "Match feedback to latency: silent under 200ms, hairline bar up to 1.2s, exact skeletons beyond.",
      "Lock skeleton dimensions to real rows to keep layout shift at zero.",
      "Communicate concrete stages for long-running operations.",
    ],
  },
  {
    id: "LD-008",
    slug: "holographic-3d-tilt-card",
    visualId: "holo-3d-card",
    titleZh: "会倾斜、能翻转的 3D 镭射卡片",
    titleEn: "Tilting & Flippable 3D Holographic Member Card",
    categories: ["component", "motion"],
    aspectRatio: 0.92,
    hasVideo: true,
    posterProgress: 0.42,
    durationMs: 4600,
    views: 10400,
    likes: 158,
    controls: [
      { key: "tilt", labelZh: "倾角", labelEn: "Tilt", min: 6, max: 28, step: 2, defaultValue: 18, unit: "°" },
      { key: "glare", labelZh: "高光", labelEn: "Glare", min: 0.15, max: 0.8, step: 0.05, defaultValue: 0.48 },
      { key: "speed", labelZh: "速率", labelEn: "Speed", min: 0.5, max: 2, step: 0.25, defaultValue: 1, unit: "×" },
    ],
    tokens: [
      { name: "Deep Space", hex: "#0B0F24" },
      { name: "Cobalt Foil", hex: "#2844D8" },
      { name: "Holo Cyan", hex: "#7CE8FF" },
      { name: "Silver Ink", hex: "#EEF2FF" },
    ],
    typographyMeta: "Archivo / Geometric Emblem + Mono ID",
    layoutMeta: "Centered Plinth / 3D Tilt ±14deg + Glare",
    cli: "npx lookdesign add holographic-3d-tilt-card",
    skillMd: `# 3D Holographic Tilt & Flip Card

## Physical Optics
- Map pointer offset from card center to \`rotateX\` / \`rotateY\` clamped to \`±14deg\` under \`perspective: 1000px\`.
- Layer a specular radial glare (\`mix-blend-mode: color-dodge\`, opacity \`0.35\`) moving opposite the tilt vector.
- Add a crisp \`1px\` top-edge specular rim and clean \`backface-visibility: hidden\` rear pass when flipped 180°.`,
    designNotesZh: [
      "指针相对中心偏移映射为 ±14° 的 3D 倾角，配合反向移动的镜面高光层模拟实体镭射箔。",
      "高光混合模式采用 color-dodge 并控制透明度 ≤ 0.35，保留暗钴蓝基底的高级质感。",
      "支持 180° 翻转查看背面条码与会员编号，背面开启 backface-visibility: hidden 防穿帮。",
    ],
    designNotesEn: [
      "Map pointer offset to ±14° 3D tilt paired with an opposing color-dodge specular sheen.",
      "Cap foil glare opacity at 0.35 so deep cobalt typography stays crisp.",
      "Support 180° card flips with clean backface-visibility separation.",
    ],
  },
  {
    id: "LD-009",
    slug: "four-card-delete-exits",
    visualId: "card-delete-exit",
    titleZh: "卡片删除的四种离场动效",
    titleEn: "Four Tactile Card Deletion Exit Animations",
    categories: ["component", "motion"],
    aspectRatio: 0.84,
    hasVideo: true,
    posterProgress: 0.58,
    durationMs: 4300,
    views: 8363,
    likes: 151,
    controls: [
      { key: "slide", labelZh: "滑距", labelEn: "Slide", min: 40, max: 130, step: 10, defaultValue: 88, unit: "px" },
      { key: "rotate", labelZh: "倾转", labelEn: "Rotate", min: 0, max: 12, step: 1, defaultValue: 4, unit: "°" },
    ],
    tokens: [
      { name: "Device Bezel", hex: "#0F1012" },
      { name: "Card White", hex: "#FFFFFF" },
      { name: "Meadow", hex: "#4D6A58" },
      { name: "Danger", hex: "#EF4444" },
    ],
    typographyMeta: "SF Pro / 15px Mobile List",
    layoutMeta: "Mobile Viewport / Collapse Height + Spring",
    designNotesZh: [
      "对比四种离场：横向滑出、微缩淡出、重力下落与原地折折叠；推荐「轻位移 + 高度平滑塌陷」组合。",
      "删除卡片后下方列表项以 240ms 平滑上移补位，切忌瞬间闪跳。",
      "纯动效研究样本（不含 Skill 文件），右侧自动切换为设计拆解视图。",
    ],
    designNotesEn: [
      "Compare swipe-out, scale-fade, gravity drop, and fold exits; favor gentle translate + smooth height collapse.",
      "Animate sibling items upward over 240ms to preserve spatial continuity.",
      "Pure motion breakdown specimen (no Skill file) — modal right pane degrades cleanly to Design Notes.",
    ],
  },
  {
    id: "LD-010",
    slug: "message-bubble-glass-materials",
    visualId: "cloud-bubbles",
    titleZh: "消息气泡的材质与动效",
    titleEn: "Translucent Message Bubble Materials & Spring Entry",
    categories: ["component", "motion"],
    aspectRatio: 1.06,
    hasVideo: true,
    posterProgress: 0.54,
    durationMs: 4000,
    views: 12100,
    likes: 204,
    tokens: [
      { name: "Sky Canvas", hex: "#6CA6E8" },
      { name: "Frost Fill", hex: "rgba(255,255,255,0.28)" },
      { name: "Specular Rim", hex: "rgba(255,255,255,0.62)" },
      { name: "Deep Sky", hex: "#1E3A5F" },
    ],
    typographyMeta: "Inter / 14px Chat Bubbles",
    layoutMeta: "Atmospheric Backdrop + Segmented Material Switcher",
    designNotesZh: [
      "在云层高动态背景上展示 6 种磨砂材质（Cirrus / Frost / Aqua / Smoked 等）的对比度与折射边界。",
      "新消息以底部 14px 上浮 + 轻微缩放（0.94 → 1）弹性入场，同时气泡描边做 1px 高光提亮。",
    ],
    designNotesEn: [
      "Benchmark six frosted glass material presets over a bright cloudscape backdrop.",
      "Enter new messages with a 14px spring rise and 1px specular border highlight.",
    ],
  },
  {
    id: "LD-011",
    slug: "physics-shockwave-pulse-ring",
    visualId: "shockwave-ring",
    titleZh: "有物理质感的冲击波光环",
    titleEn: "Physical Shockwave Pulse Ring on Dark Console",
    categories: ["motion"],
    aspectRatio: 1.3,
    hasVideo: true,
    posterProgress: 0.46,
    durationMs: 3800,
    views: 39200,
    likes: 764,
    controls: [
      { key: "radius", labelZh: "波径", labelEn: "Radius", min: 80, max: 220, step: 10, defaultValue: 150, unit: "px" },
      { key: "speed", labelZh: "波速", labelEn: "Speed", min: 0.5, max: 2, step: 0.25, defaultValue: 1, unit: "×" },
    ],
    tokens: [
      { name: "Console", hex: "#0D0E11" },
      { name: "Row Surface", hex: "#16181D" },
      { name: "Pulse White", hex: "#F5F7FA" },
      { name: "Signal Amber", hex: "#F59E0B" },
    ],
    typographyMeta: "Archivo + IBM Plex Mono / Timeline Console",
    layoutMeta: "Dark Telemetry Shell / Radial Wave Overlay",
    cli: "npx lookdesign add physics-shockwave-pulse-ring",
    skillMd: `# Physical Shockwave Pulse Feedback

## Wave Physics
- Trigger a dual-ring radial expansion (\`scale 0.4 → 2.6\`, \`border-width 2px → 0.5px\`) from the exact pointer click coordinate.
- Pair fast initial velocity (\`cubic-bezier(0.12, 0.85, 0.28, 1)\`, \`520ms\`) with inverse-square opacity falloff so the ring dissipates physically.
- Keep ring chroma neutral white/ice (\`rgba(255,255,255,0.45)\`) on dark console surfaces so it highlights state changes without neon clutter.`,
    designNotesZh: [
      "从点击坐标原点发射双层同心扩散波，外环衰减快、内环线宽由 2px 收细至 0.5px。",
      "速度曲线采用强初速度 + 平滑衰减，模拟真实物理水波/声波能量耗散。",
      "在深黑监控台里使用中性冷白光环，克制清晰，不抢占告警语义色。",
    ],
    designNotesEn: [
      "Emit a dual concentric wave from the exact pointer origin with thinning stroke width.",
      "Use high initial velocity and inverse-square opacity decay for believable physics.",
      "Keep wave tint neutral ice-white so it never collides with semantic alert colors.",
    ],
  },
  {
    id: "LD-012",
    slug: "mobile-interface-continuity",
    visualId: "library-continuity",
    titleZh: "善用界面连续性，让切换更流畅",
    titleEn: "Spatial Continuity for Seamless Mobile Transitions",
    categories: ["motion"],
    aspectRatio: 0.85,
    hasVideo: true,
    posterProgress: 0.5,
    durationMs: 4400,
    views: 20400,
    likes: 386,
    /* Pure visual specimen with no Skill & no long breakdown -> tests single-column centered pure-media modal */
  },
];

export function getSpecimenBySlug(slug: string): Specimen | undefined {
  return SPECIMENS.find((item) => item.slug === slug || item.id === slug);
}
