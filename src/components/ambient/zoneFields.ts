// 五区背景的纯数学矢量几何生成 + 按本地时刻分档的日光方向。
//
// 纯函数，零 DOM / React 依赖，可直接在 node --test 中验证几何曲线闭合、
// 数值有限与区间边界。由 AmbientBackdrop 渲染到桌面底纹与光标透镜两层，
// 保持 1440×900 视口下逐像素对齐。

import type { ZoneId } from '../deck/zones.ts';

export const FIELD_W = 1440;
export const FIELD_H = 900;
export const FIELD_VIEWBOX = `0 0 ${FIELD_W} ${FIELD_H}`;

export type DaylightSlot = 'morning' | 'day' | 'dusk' | 'night';

/** 按本地小时（0–23）给出书桌自然光时段；非法数安全回落 'day' */
export function daylightSlot(hour: number): DaylightSlot {
  if (!Number.isFinite(hour)) return 'day';
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h <= 10) return 'morning';
  if (h >= 11 && h <= 15) return 'day';
  if (h >= 16 && h <= 19) return 'dusk';
  return 'night';
}

const fmt = (n: number) => Number(n.toFixed(1));

function polylinePath(points: [number, number][], closed = false): string {
  if (points.length === 0) return '';
  const parts = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${fmt(x)} ${fmt(y)}`);
  return closed ? `${parts.join(' ')} Z` : parts.join(' ');
}

export interface ZoneFieldPaths {
  /** 主结构线（高一档清晰度） */
  primary: string[];
  /** 辅刻度线 / 细微构造线 */
  secondary: string[];
  /** 极细节点标（十字准星 / 星点） */
  marks: [number, number][];
}

/** 01 Classic：制图圆规弧、正弦切线包络与角部十字定位标 */
function classicField(): ZoneFieldPaths {
  const primary: string[] = [];
  const secondary: string[] = [];

  // 主参数正弦曲线 y(x) = 455 - 148 * sin((x - 160) / 185)
  const wave: [number, number][] = [];
  for (let x = 40; x <= 1400; x += 18) {
    const y = 455 - 148 * Math.sin((x - 160) / 185);
    wave.push([x, y]);
  }
  primary.push(polylinePath(wave));

  // 切线族：在 7 个特征点画定长切线，构成经典的微积分切线包络
  for (const x0 of [190, 360, 520, 720, 920, 1090, 1260]) {
    const y0 = 455 - 148 * Math.sin((x0 - 160) / 185);
    const dy = -(148 / 185) * Math.cos((x0 - 160) / 185);
    const len = 115;
    const norm = Math.hypot(1, dy);
    const dx = (len / norm);
    const sy = (len * dy) / norm;
    secondary.push(`M${fmt(x0 - dx)} ${fmt(y0 - sy)} L${fmt(x0 + dx)} ${fmt(y0 + sy)}`);
  }

  // 圆规构造弧（左下与右上对称呼应封面的圆规作图）
  primary.push('M 84 680 A 380 380 0 0 1 640 120');
  primary.push('M 800 790 A 410 410 0 0 0 1356 210');
  secondary.push('M 140 720 A 310 310 0 0 1 590 190');

  // 量角器弧刻度（右下圆弧局部）
  const cx = 1190;
  const cy = 690;
  const rIn = 235;
  const rOut = 248;
  for (let deg = 195; deg <= 265; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    secondary.push(
      `M${fmt(cx + rIn * Math.cos(rad))} ${fmt(cy + rIn * Math.sin(rad))} L${fmt(cx + rOut * Math.cos(rad))} ${fmt(cy + rOut * Math.sin(rad))}`,
    );
  }

  const marks: [number, number][] = [
    [210, 180],
    [1230, 180],
    [210, 720],
    [1230, 720],
    [720, 455],
  ];
  return { primary, secondary, marks };
}

/** 02 Grill：炉火等温轮廓场（Thermal Isolines）与向上热流线 */
function grillField(): ZoneFieldPaths {
  const primary: string[] = [];
  const secondary: string[] = [];
  const cx = 720;
  const cy = 910;

  // 8 道嵌套等温弧：靠近卡底铁砧最密集，向外柔和舒展
  const radii = [165, 245, 335, 435, 545, 665, 795, 935];
  radii.forEach((rx, idx) => {
    const ry = rx * 0.72;
    const pts: [number, number][] = [];
    for (let deg = 4; deg <= 176; deg += 4) {
      const t = (deg * Math.PI) / 180;
      // 向上略拉起的热对流变形：正上方热羽更高
      const plume = 1 + 0.16 * Math.pow(Math.sin(t), 3);
      const x = cx + rx * Math.cos(t);
      const y = cy - ry * Math.sin(t) * plume;
      pts.push([x, y]);
    }
    (idx % 2 === 0 ? primary : secondary).push(polylinePath(pts));
  });

  // 6 道向上扩散的热流轨迹线
  for (const spread of [-3.2, -1.9, -0.75, 0.75, 1.9, 3.2]) {
    const pts: [number, number][] = [];
    for (let s = 0; s <= 16; s++) {
      const u = s / 16;
      const y = 890 - u * 780;
      const x = cx + spread * (70 * u + 115 * u * u);
      pts.push([x, y]);
    }
    secondary.push(polylinePath(pts));
  }

  // 中轴温度标尺刻度
  for (let y = 180; y <= 780; y += 60) {
    secondary.push(`M${cx - 8} ${y} L${cx + 8} ${y}`);
  }

  const marks: [number, number][] = [
    [720, 720],
    [460, 620],
    [980, 620],
    [320, 420],
    [1120, 420],
  ];
  return { primary, secondary, marks };
}

/** 03 9.0 Trivial：极坐标星盘（Polar Astrolabe）与黄金对数螺线 */
function trivialField(): ZoneFieldPaths {
  const primary: string[] = [];
  const secondary: string[] = [];
  const cx = 720;
  const cy = 435;

  // 同心轨道圈
  for (const [r, major] of [
    [135, false],
    [220, true],
    [315, false],
    [420, true],
    [535, false],
    [660, true],
  ] as [number, number | boolean][]) {
    const d = `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
    (major ? primary : secondary).push(d);
  }

  // 24 根极角辐射线（每 15° 一道，每 45° 为主线）
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 45 === 0;
    const r0 = isMajor ? 135 : 315;
    const r1 = isMajor ? 680 : 420;
    secondary.push(
      `M${fmt(cx + r0 * Math.cos(rad))} ${fmt(cy + r0 * Math.sin(rad))} L${fmt(cx + r1 * Math.cos(rad))} ${fmt(cy + r1 * Math.sin(rad))}`,
    );
  }

  // 两条中心对称的数学黄金对数螺线 r(θ) = a * φ^(2θ/π)
  const phi = (1 + Math.sqrt(5)) / 2;
  const b = (2 * Math.log(phi)) / Math.PI;
  for (const offset of [0, Math.PI]) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 115; i++) {
      const theta = -1.2 + i * 0.1;
      const r = 26 * Math.exp(b * theta);
      if (r > 760) break;
      pts.push([cx + r * Math.cos(theta + offset), cy + r * Math.sin(theta + offset)]);
    }
    primary.push(polylinePath(pts));
  }

  // 星盘节点坐标（落在黄金螺线与轨道交点附近）
  const marks: [number, number][] = [
    [cx + 220 * Math.cos(-0.6), cy + 220 * Math.sin(-0.6)],
    [cx + 420 * Math.cos(0.45), cy + 420 * Math.sin(0.45)],
    [cx + 420 * Math.cos(2.65), cy + 420 * Math.sin(2.65)],
    [cx + 535 * Math.cos(-2.1), cy + 535 * Math.sin(-2.1)],
    [cx + 315 * Math.cos(1.75), cy + 315 * Math.sin(1.75)],
    [cx + 535 * Math.cos(1.05), cy + 535 * Math.sin(1.05)],
  ].map(([x, y]) => [fmt(x), fmt(y)]);

  return { primary, secondary, marks };
}

/** 04 Board：牛津编目卡横线目录墙 + 双栏红/绿边线与标尺 */
function boardField(): ZoneFieldPaths {
  const primary: string[] = [];
  const secondary: string[] = [];

  // 双竖向目录边栏（左 196 / 206，右 1234 / 1244）
  primary.push('M 196 40 L 196 860', 'M 1244 40 L 1244 860');
  secondary.push('M 206 40 L 206 860', 'M 1234 40 L 1234 860');

  // 顶部双横索引头线
  primary.push('M 110 132 L 1330 132');
  secondary.push('M 110 140 L 1330 140');

  // 等距编目横线（每 54px 一行，避开边缘）
  for (let y = 194; y <= 788; y += 54) {
    secondary.push(`M 140 ${y} L 1300 ${y}`);
  }

  // 右侧分类标尺短刻度（每 4 格一条长刻度）
  for (let i = 0; i <= 22; i++) {
    const y = 160 + i * 27;
    const tick = i % 4 === 0 ? 18 : 9;
    secondary.push(`M ${1244} ${y} L ${1244 + tick} ${y}`);
  }

  // 四角档案定位括角
  primary.push(
    'M 136 104 L 136 78 L 162 78',
    'M 1304 104 L 1304 78 L 1278 78',
    'M 136 796 L 136 822 L 162 822',
    'M 1304 796 L 1304 822 L 1278 822',
  );

  const marks: [number, number][] = [
    [196, 132],
    [1244, 132],
    [196, 734],
    [1244, 734],
  ];
  return { primary, secondary, marks };
}

/** 05 Sealed：钞票与机密档案级玑镂防伪花纹（Guilloché Hypotrochoid & Ribbons） */
function sealedField(): ZoneFieldPaths {
  const primary: string[] = [];
  const secondary: string[] = [];
  const cx = 720;
  const cy = 445;

  // 外环 12 瓣防伪玑镂玫瑰曲线（参数内摆线）
  const guilloche = (R: number, r: number, d: number, steps: number, phase = 0): string => {
    const pts: [number, number][] = [];
    const ratio = (R - r) / r;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const x = cx + (R - r) * Math.cos(t + phase) + d * Math.cos(ratio * t - phase);
      const y = cy + (R - r) * Math.sin(t + phase) - d * Math.sin(ratio * t - phase);
      pts.push([x, y]);
    }
    return polylinePath(pts, true);
  };

  primary.push(guilloche(420, 35, 62, 240, 0));
  secondary.push(guilloche(420, 35, 62, 240, Math.PI / 12));
  primary.push(guilloche(288, 36, 46, 180, 0));
  secondary.push(guilloche(288, 36, 46, 180, Math.PI / 8));

  // 上下两条交织余弦防伪花边带
  for (const baseY of [112, 788]) {
    for (const phase of [0, Math.PI]) {
      const pts: [number, number][] = [];
      for (let x = 90; x <= 1350; x += 14) {
        const y = baseY + 14 * Math.sin((x - 90) / 36 + phase);
        pts.push([x, y]);
      }
      secondary.push(polylinePath(pts));
    }
  }

  // 双重密卷安全边框
  primary.push('M 96 76 L 1344 76 L 1344 824 L 96 824 Z');
  secondary.push('M 110 90 L 1330 90 L 1330 810 L 110 810 Z');

  const marks: [number, number][] = [
    [110, 90],
    [1330, 90],
    [110, 810],
    [1330, 810],
  ];
  return { primary, secondary, marks };
}

const BUILDERS: Record<ZoneId, () => ZoneFieldPaths> = {
  classic: classicField,
  grill: grillField,
  trivial: trivialField,
  board: boardField,
  sealed: sealedField,
};

/** 预计算的五区数学矢量场：构建/模块加载时算一次，渲染期零计算开销 */
export const ZONE_FIELDS: Record<ZoneId, ZoneFieldPaths> = {
  classic: BUILDERS.classic(),
  grill: BUILDERS.grill(),
  trivial: BUILDERS.trivial(),
  board: BUILDERS.board(),
  sealed: BUILDERS.sealed(),
};
