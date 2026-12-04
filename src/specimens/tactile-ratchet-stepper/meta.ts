import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-001",
  slug: "tactile-ratchet-stepper",
  visualId: "tactile-ratchet-stepper",
  titleZh: "弹性数字步进器",
  titleEn: "Tactile Number Stepper",
  subtitleZh: "组件 · 购物车数量调节与实时结算",
  subtitleEn: "Component · Checkout cart & drag scrub",
  introZh:
    "将触感数字步进器嵌入真实的购物车结算卡片：支持 ±1 点按与横向拖拽快拨，拖动或增减件数时免邮进度条、小计运费与结算总额同步实时更新。",
  introEn:
    "Embedded inside a live checkout bag card: pairs ±1 taps and drag scrubbing with live free-shipping progress, subtotal calculation, and checkout state.",
  stageBackdrop: "radial-gradient(ellipse at 50% -10%, #3A2C22 0%, #241D18 54%, #161311 100%)",
  categories: ["component", "animation"],
  aspectRatio: 1.25,
  hasVideo: true,
  posterProgress: 0.5,
  durationMs: 4600,
  views: 0,
  likes: 18,
  hasDocs: true,
  alignFirst: true,
  controls: [
    { key: "stiffness", labelZh: "弹簧刚度", labelEn: "Stiffness", min: 140, max: 460, step: 20, defaultValue: 300 },
    { key: "resistance", labelZh: "拖拽阻力", labelEn: "Resistance", min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.0 },
    { key: "rate", labelZh: "连发速率", labelEn: "Rate", min: 0.5, max: 2.2, step: 0.1, defaultValue: 1.0, unit: "×" },
  ],
  designNotesZh: [
    "支持单击、长按加速连发，以及按住中间白块左右拖曳连续变速，松手由二阶阻尼弹簧弹回居中。",
    "数字采用逐位垂直滚筒与上下羽化遮罩，24ms 进位错峰，9 ↔ 10 位数宽度平滑伸缩不硬跳。",
    "触达 0 / 14 边界触发轻度正弦阻尼回震；在 Demo 中可实时调节刚度、阻力与连发速率。",
  ],
  designNotesEn: [
    "Supports ±1 taps, accelerating hold-to-repeat, and horizontal drag scrubbing with 2nd-order spring snap-back.",
    "Per-digit vertical rolling drum with edge feathering, 24ms carry stagger, and smooth 9 ↔ 10 width easing.",
    "Damped sine boundary shake at 0 / 14 limits, with live stiffness, drag resistance, and repeat-rate controls.",
  ],
};
