// 卡面工艺与实时微件的纯逻辑：
//   - grillHeatLevel：把待复烤题数映射到 0–5 档炉温刻度
//   - classicBankBars：把经典区四个库的完成度折算为比例尺占比
//   - COVER_VECTORS：五张卡封面裸眼 3D 视差中景/前景的纯数学矢量路径（viewBox 340×224）
//     遵循「减法衬托」原则：绝不重画 JPG 里已有的曲线/钥匙孔/放大镜，只用精密外围构造线、
//     刻度标与轨道环为原图建立实体纵深；05 密卷的玑镂玫瑰圈固定居中于封蜡印 (238, 125)。
//
// 纯函数，零 DOM / React 依赖，可直接在 node --test 里测。

import type { ZoneId } from './zones.ts';

export const COVER_VIEWBOX = '0 0 340 224';

export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** 待复烤题数 → 0–5 档锻炉温度刻度 */
export function grillHeatLevel(count: number): HeatLevel {
  if (!Number.isFinite(count) || count <= 0) return 0;
  if (count <= 3) return 1;
  if (count <= 8) return 2;
  if (count <= 16) return 3;
  if (count <= 28) return 4;
  return 5;
}

export interface BankStat {
  id: string;
  done: number;
  total: number;
}

export interface BankBarSegment {
  id: string;
  /** 占总宽度的权重百分比（0–100） */
  sharePct: number;
  /** 本库已完成百分比（0–100） */
  donePct: number;
  done: number;
  total: number;
}

/** 经典区四个真题库的制图比例尺数据：过滤空库，完成度夹紧到 0–100% */
export function classicBankBars(banks: readonly BankStat[]): BankBarSegment[] {
  const valid = banks.filter((b) => Number.isFinite(b.total) && b.total > 0);
  const sum = valid.reduce((acc, b) => acc + b.total, 0);
  if (sum <= 0) return [];
  return valid.map((b) => {
    const done = Math.max(0, Math.min(b.total, Number.isFinite(b.done) ? b.done : 0));
    return {
      id: b.id,
      sharePct: Number(((b.total / sum) * 100).toFixed(2)),
      donePct: Number(((done / b.total) * 100).toFixed(1)),
      done,
      total: b.total,
    };
  });
}

export interface CoverVectorSpec {
  /** 中景视差层（柔和漂移 3–4px，不遮挡封面主视觉） */
  mid: string[];
  /** 前景视差与箔金层（共面运动，确保箔金光谱与前景细线严格贴合不脱节） */
  fg: string[];
  /** 前景微小节点（十字准星 / 星点 / 火花） */
  nodes: [number, number][];
  /** 是否锁死前景位移（05 密卷的封蜡玑镂圈必须严丝合缝贴在 (238, 125) 上） */
  anchorFg?: boolean;
}

const fmt = (n: number) => Number(n.toFixed(1));

function hypotrochoidPath(cx: number, cy: number, R: number, r: number, d: number, steps: number): string {
  const ratio = (R - r) / r;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = cx + (R - r) * Math.cos(t) + d * Math.cos(ratio * t);
    const y = cy + (R - r) * Math.sin(t) - d * Math.sin(ratio * t);
    pts.push(`${i === 0 ? 'M' : 'L'}${fmt(x)} ${fmt(y)}`);
  }
  return `${pts.join(' ')} Z`;
}

/** 构造分段星盘断弧（围绕 9.0 原图钥匙孔 (187, 103) 的精密天球游标） */
function arc(cx: number, cy: number, r: number, deg0: number, deg1: number): string {
  const a0 = (deg0 * Math.PI) / 180;
  const a1 = (deg1 * Math.PI) / 180;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = Math.abs(deg1 - deg0) > 180 ? 1 : 0;
  return `M ${fmt(x0)} ${fmt(y0)} A ${r} ${r} 0 ${large} 1 ${fmt(x1)} ${fmt(y1)}`;
}

/** 预计算的五张卡封面 3D 视差数学矢量（340×224，1:1 匹配 .coverBox，零 112% 偏移） */
export const COVER_VECTORS: Record<ZoneId, CoverVectorSpec> = {
  classic: {
    // 避让原图中心蓝曲线与右下圆规：仅在外缘做极细建筑制图弧与精密裁切标尺
    mid: [
      'M 18 198 A 148 148 0 0 1 178 24',
      'M 22 206 L 318 206',
    ],
    fg: [
      'M 16 54 L 16 40 L 30 40',
      'M 324 186 L 324 200 L 310 200',
      'M 24 206 L 24 199 M 84 206 L 84 201 M 144 206 L 144 199 M 204 206 L 204 201 M 264 206 L 264 199',
    ],
    nodes: [
      [178, 24],
      [308, 54],
    ],
  },
  grill: {
    // 保留原图炽热三次曲线与铁砧为主角：仅在外侧添置炉温刻度标尺与底部热波等温弧
    mid: [
      'M 78 218 A 104 54 0 0 1 262 218',
      'M 42 222 A 142 74 0 0 1 298 222',
    ],
    fg: [
      'M 18 82 L 28 82 M 18 106 L 24 106 M 18 130 L 28 130 M 18 154 L 24 154',
      'M 312 82 L 322 82 M 316 106 L 322 106 M 312 130 L 322 130 M 316 154 L 322 154',
      'M 122 210 L 218 210',
    ],
    nodes: [
      [28, 82],
      [312, 130],
      [170, 210],
    ],
  },
  trivial: {
    // 围绕原图钥匙孔 (55%, 46%) ≈ (187, 103) 的单层断弧天球仪游标 + 稀疏刻度，绝不重画钥匙孔
    mid: [
      arc(187, 103, 76, -155, -28),
      arc(187, 103, 76, 22, 148),
      'M 187 18 L 187 34 M 187 172 L 187 188 M 96 103 L 112 103 M 262 103 L 278 103',
    ],
    fg: [
      arc(187, 103, 54, -125, -42),
      arc(187, 103, 54, 40, 128),
      arc(187, 103, 94, -18, 28),
      arc(187, 103, 94, 152, 206),
    ],
    nodes: [
      [187, 27],
      [263, 103],
      [111, 103],
      [234, 52],
      [134, 158],
    ],
  },
  board: {
    // 避让原图左中抽屉与右下放大镜：仅保留典雅的档案编目四角定位括角与左侧标尺线
    mid: [
      'M 18 52 L 322 52',
      'M 18 198 L 322 198',
    ],
    fg: [
      'M 18 68 L 18 52 L 34 52',
      'M 322 68 L 322 52 L 306 52',
      'M 18 182 L 18 198 L 34 198',
      'M 322 182 L 322 198 L 306 198',
    ],
    nodes: [
      [18, 125],
      [322, 125],
    ],
  },
  sealed: {
    // 精确钉在 CSS 金色封蜡印 (70%, 56%) = (238, 125) 上的单圈防伪玑镂玫瑰 + 信封折盖细线
    mid: [
      'M 0 0 L 170 114 L 340 0',
      'M 14 14 L 326 14 L 326 210 L 14 210 Z',
    ],
    fg: [
      hypotrochoidPath(238, 125, 42, 7, 8, 120),
      'M 238 77 A 48 48 0 1 0 238 173 A 48 48 0 1 0 238 77 Z',
    ],
    nodes: [
      [170, 114],
      [26, 200],
      [314, 200],
    ],
    anchorFg: true,
  },
};
