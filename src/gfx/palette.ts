/**
 * Сквозная палитра фона по актам: перетекает от серых окраин (акты 0–I)
 * к тёплому Арбату (III) и неону бизнес-центра (IV–VI). Метро (II) — свой
 * холодный флуоресцентный тон.
 *
 * «warm» — тёплый свет фонарей/подъездов, остаётся янтарным во всех актах
 * (контраст холода). «neon» — вывески/гирлянды, растёт к центру.
 */

export interface ActPalette {
  skyTop: string;
  skyLow: string;
  /** 3 оттенка дальнего силуэта. */
  far: [string, string, string];
  /** Фасады среднего слоя. */
  mid: [string, string, string];
  /** Фасады уличной стены (1×). */
  near: [string, string, string, string];
  windowLit: string;
  windowDim: string;
  neon: string;
  warm: string;
  groundTop: string;
  groundBottom: string;
}

export const ACT_PALETTES: ActPalette[] = [
  // 0 — Южное Бутово: серые панельки, редкий тёплый свет
  {
    skyTop: '#0a0f1a', skyLow: '#2a3038',
    far: ['#161c26', '#1a212c', '#11161f'],
    mid: ['#242b36', '#1e252f', '#283038'],
    near: ['#2a323e', '#2e3844', '#262e38', '#323c48'],
    windowLit: '#ffb85c', windowDim: '#3a4352',
    neon: '#ff7b00', warm: '#ffb84d',
    groundTop: '#2a3138', groundBottom: '#171c22',
  },
  // I — район: чуть холоднее
  {
    skyTop: '#0b0e18', skyLow: '#252b3a',
    far: ['#151a26', '#181e2c', '#10141e'],
    mid: ['#222833', '#1c222c', '#26303c'],
    near: ['#28303c', '#2c3442', '#242c36', '#303a48'],
    windowLit: '#ffb85c', windowDim: '#38424f',
    neon: '#ff7b00', warm: '#ffb84d',
    groundTop: '#283036', groundBottom: '#161a20',
  },
  // II — метро: холодный бетон и флуоресцент
  {
    skyTop: '#04060a', skyLow: '#0c1220',
    far: ['#0e1420', '#121a28', '#0a0f1a'],
    mid: ['#242e3c', '#1e2836', '#2a3444'],
    near: ['#283242', '#2c384a', '#242c3a', '#303c4e'],
    windowLit: '#cfe0ff', windowDim: '#2e3846',
    neon: '#5f7fff', warm: '#ffb84d',
    groundTop: '#1c2432', groundBottom: '#0c121c',
  },
  // III — Старый Арбат: тёплый кирпич и витрины
  {
    skyTop: '#0e0a18', skyLow: '#33222e',
    far: ['#1a1220', '#1e1528', '#140e1a'],
    mid: ['#3a2c30', '#32242a', '#403238'],
    near: ['#403034', '#44363c', '#382a30', '#48383e'],
    windowLit: '#ffc86b', windowDim: '#4a3840',
    neon: '#e0562b', warm: '#ffb84d',
    groundTop: '#332a30', groundBottom: '#1c161c',
  },
  // IV — Новый Арбат: стекло-бетон и неон
  {
    skyTop: '#060a16', skyLow: '#122038',
    far: ['#0f1626', '#121a2e', '#0a101e'],
    mid: ['#1c2638', '#16202e', '#22304a'],
    near: ['#202c40', '#263448', '#1c2838', '#2c3a52'],
    windowLit: '#bfe0ff', windowDim: '#2e3c54',
    neon: '#6e7bff', warm: '#ffb84d',
    groundTop: '#1a2232', groundBottom: '#0d1120',
  },
  // V — набережная: холодная вода, неон Сити вдали
  {
    skyTop: '#060b16', skyLow: '#0e1830',
    far: ['#0d1424', '#101a2e', '#080f1a'],
    mid: ['#1a2436', '#15202e', '#20304a'],
    near: ['#1e2a3e', '#243046', '#1a2638', '#2a3650'],
    windowLit: '#cfeeff', windowDim: '#2a3a52',
    neon: '#7b9fff', warm: '#ffb84d',
    groundTop: '#16202e', groundBottom: '#0a0f1c',
  },
  // VI — пентхаус: пик плотного неона
  {
    skyTop: '#050712', skyLow: '#0e1230',
    far: ['#0c1122', '#0f1428', '#080b14'],
    mid: ['#161c2e', '#121826', '#1a2140'],
    near: ['#1c2440', '#202a4a', '#182038', '#263054'],
    windowLit: '#d8ccff', windowDim: '#2a3454',
    neon: '#ff6b9d', warm: '#ffb84d',
    groundTop: '#141a28', groundBottom: '#0a0e1a',
  },
];

/** Палитра акта (кламп 0..6, fallback — акт 0). */
export function actPalette(act: number): ActPalette {
  return ACT_PALETTES[Math.max(0, Math.min(6, Math.floor(act)))] ?? ACT_PALETTES[0];
}

/** Уличные акты с проезжей частью (метро/набережная/пентхаус — без дороги). */
export function isStreetAct(act: number): boolean {
  return act === 0 || act === 1 || act === 3 || act === 4;
}

/** Полоса дороги по Y: выше — проезжая часть, ниже — тротуар. */
export const ROAD_Y = 136;
