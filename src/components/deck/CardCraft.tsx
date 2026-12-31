'use client';

// 卡面物理工艺与实时微件组件：
//   - CoverParallax：放在 .coverBox 内的纯矢量 3D 视差中/前景 + 9.0 解锁态全息衍射箔金（绝不使用 <div> 或文本节点）
//   - CardSpecimen：放在 .body 内的五区专属活体微缩仪表，用真实题库与记录数据消解卡面空白
//
// 零 React state、零事件监听、零 getBoundingClientRect：全部视差与箔金位移直接读外层
// useCardTilt 写入的 --glare-x / --glare-y，跟手全程 60fps 零重渲染。

import { memo, useId } from 'react';
import { useLang } from '@/lib/LangContext';
import type { BankStat } from './craftGeometry';
import { classicBankBars, COVER_VECTORS, COVER_VIEWBOX, grillHeatLevel } from './craftGeometry';
import styles from './CardCraft.module.css';
import type { ZoneId } from './zones';

export interface DeckSpecimens {
  classic: {
    done: number;
    total: number;
    banks: BankStat[];
  };
  grill: {
    bound: number;
    missed: number;
    total: number;
  };
  trivial: {
    done: number;
    total: number;
    diagPassed: boolean;
    diagLeft: number;
  };
  sealed: {
    phase: 'before' | 'open' | 'ended' | null;
    unlocked: boolean;
    done: number;
    total: number;
  };
}

/**
 * 五张卡各自的金属/箔金光谱：
 * 连续彩虹全息衍射只留给已解锁的 9.0 Trivial；其余各区采用克制的单金属高光。
 */
const FOIL_STOPS: Record<ZoneId, [string, string][]> = {
  classic: [
    ['0%', 'rgba(130, 168, 255, 0.08)'],
    ['38%', 'rgba(196, 220, 255, 0.72)'],
    ['50%', 'rgba(255, 255, 255, 0.92)'],
    ['62%', 'rgba(130, 168, 255, 0.68)'],
    ['100%', 'rgba(74, 108, 247, 0.08)'],
  ],
  grill: [
    ['0%', 'rgba(242, 118, 46, 0.08)'],
    ['36%', 'rgba(255, 186, 102, 0.78)'],
    ['50%', 'rgba(255, 245, 214, 0.94)'],
    ['64%', 'rgba(255, 140, 56, 0.74)'],
    ['100%', 'rgba(180, 62, 18, 0.08)'],
  ],
  trivial: [
    // 已解锁 9.0 专属全息衍射光谱：青 → 冰珠白 → 暖金 → 紫罗兰 → 天蓝 → 翠青
    ['0%', 'rgba(0, 200, 194, 0.2)'],
    ['18%', 'rgba(130, 255, 248, 0.9)'],
    ['36%', 'rgba(255, 232, 152, 0.88)'],
    ['52%', 'rgba(222, 166, 255, 0.86)'],
    ['70%', 'rgba(92, 212, 255, 0.92)'],
    ['86%', 'rgba(176, 255, 238, 0.88)'],
    ['100%', 'rgba(0, 200, 194, 0.2)'],
  ],
  board: [
    ['0%', 'rgba(140, 188, 152, 0.08)'],
    ['40%', 'rgba(232, 244, 228, 0.74)'],
    ['52%', 'rgba(255, 252, 238, 0.88)'],
    ['66%', 'rgba(154, 198, 162, 0.68)'],
    ['100%', 'rgba(90, 138, 106, 0.08)'],
  ],
  sealed: [
    // 密卷古金防伪箔：深古金 → 亮金 → 象牙高光 → 暖金
    ['0%', 'rgba(180, 132, 46, 0.14)'],
    ['36%', 'rgba(245, 214, 136, 0.86)'],
    ['50%', 'rgba(255, 249, 222, 0.95)'],
    ['66%', 'rgba(222, 174, 80, 0.82)'],
    ['100%', 'rgba(146, 98, 30, 0.14)'],
  ],
};

const TRIVIAL_LOCKED_STOPS: [string, string][] = [
  ['0%', 'rgba(110, 210, 224, 0.08)'],
  ['42%', 'rgba(184, 244, 248, 0.68)'],
  ['50%', 'rgba(240, 254, 255, 0.84)'],
  ['60%', 'rgba(110, 210, 224, 0.62)'],
  ['100%', 'rgba(64, 84, 196, 0.08)'],
];

/**
 * 封面内的 3D 分层视差矢量 + 箔金衍射层。
 * 箔金蒙版与前景矢量共用同一个 <svg className={styles.parallaxFg}>，随前景共面运动，
 * 倾斜时箔金光谱永远严格贴合线条与节点，零错位。
 * 刻意只用 <span> 与 <svg>（不含 <div>，也不含任何文本），满足 .coverBox 隔离组的全部纪律。
 */
export const CoverParallax = memo(function CoverParallax({
  zone,
  locked,
}: {
  zone: ZoneId;
  locked: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const maskId = `foil-m-${uid}`;
  const gradId = `foil-g-${uid}`;
  const vec = COVER_VECTORS[zone];
  const stops = zone === 'trivial' && locked ? TRIVIAL_LOCKED_STOPS : FOIL_STOPS[zone];

  return (
    <span
      className={styles.coverCraft}
      data-zone={zone}
      data-locked={locked ? 'true' : undefined}
      data-anchor-fg={vec.anchorFg ? 'true' : undefined}
      aria-hidden="true"
    >
      {/* 05 密卷：实体牛皮纸信封三角折盖暗影；03 9.0 锁定态：半透明晶体封印霜纹 */}
      {zone === 'sealed' && <span className={styles.envelopeFlap} />}
      {zone === 'trivial' && locked && <span className={styles.crystalFrost} />}

      {/* 中景视差矢量（克制的 3–4px 纵深错位） */}
      <svg
        className={styles.parallaxMid}
        viewBox={COVER_VIEWBOX}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <g className={styles.vecMid}>
          {vec.mid.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      </svg>

      {/* 前景矢量 + 共面箔金层：两者在同一变换平面内，绝不脱节 */}
      <svg
        className={styles.parallaxFg}
        viewBox={COVER_VIEWBOX}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            maskContentUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="340"
            height="224"
          >
            <g fill="none" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round">
              {vec.fg.map((d, i) => (
                <path key={`f${i}`} d={d} strokeWidth={zone === 'trivial' ? '2.2' : '1.9'} />
              ))}
              {vec.nodes.map(([cx, cy], i) => (
                <circle key={`n${i}`} cx={cx} cy={cy} r="2.6" fill="#ffffff" stroke="none" />
              ))}
            </g>
          </mask>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            {stops.map(([offset, color], i) => (
              <stop key={i} offset={offset} stopColor={color} />
            ))}
          </linearGradient>
        </defs>

        <g className={styles.vecFg}>
          {vec.fg.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g className={styles.vecNodes}>
          {vec.nodes.map(([cx, cy], i) => (
            <g key={i} transform={`translate(${cx} ${cy})`}>
              <path d="M-4 0 L4 0 M0 -4 L0 4" />
              <circle cx="0" cy="0" r="1.5" />
            </g>
          ))}
        </g>

        <g className={styles.foilGroup} mask={`url(#${maskId})`}>
          <rect
            className={styles.foilSheet}
            x="-170"
            y="-112"
            width="680"
            height="448"
            fill={`url(#${gradId})`}
          />
        </g>
      </svg>
    </span>
  );
});

/**
 * 卡面下半区的专属活体微件：未传入真实数据时绝不编造虚假状态。
 * 非前牌时加 aria-hidden，防止不可见侧牌的微件文本泄露给读屏。
 */
export function CardSpecimen({
  zone,
  specimens,
  locked,
  isFront,
}: {
  zone: ZoneId;
  specimens?: DeckSpecimens;
  locked: boolean;
  isFront: boolean;
}) {
  const { t } = useLang();
  const hidden = isFront ? undefined : true;

  if (zone === 'classic') {
    const data = specimens?.classic;
    if (!data || data.total <= 0) return null;
    const bars = classicBankBars(data.banks);
    const pct = Math.round((data.done / data.total) * 100);
    return (
      <div className={`${styles.specimen} ${styles.specimenClassic}`} aria-hidden={hidden}>
        <div className={styles.specHead}>
          <span className={styles.specMono}>{t.specimen.classicProgress(data.done, data.total)}</span>
          <span className={styles.specStat}>{pct}%</span>
        </div>
        <div className={styles.rulerTrack} aria-hidden="true">
          {bars.map((seg) => (
            <span
              key={seg.id}
              className={styles.rulerSeg}
              style={{ flexGrow: seg.sharePct }}
            >
              <span className={styles.rulerFill} style={{ width: `${seg.donePct}%` }} />
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (zone === 'grill') {
    const data = specimens?.grill;
    if (!data) return null;
    const level = grillHeatLevel(data.total);
    const label =
      level === 0
        ? t.specimen.grillStandby
        : level <= 2
          ? t.specimen.grillWarm
          : level <= 3
            ? t.specimen.grillTempered
            : t.specimen.grillHot;
    return (
      <div className={`${styles.specimen} ${styles.specimenGrill}`} data-heat={level} aria-hidden={hidden}>
        <div className={styles.specHead}>
          <span className={styles.specMono}>{label}</span>
          <span className={styles.specStat}>{t.specimen.grillCount(data.total)}</span>
        </div>
        <div className={styles.heatBars} aria-hidden="true">
          {[1, 2, 3, 4, 5].map((step) => (
            <span
              key={step}
              className={`${styles.heatCell} ${step <= level ? styles.heatCellOn : ''}`}
              data-step={step}
            />
          ))}
        </div>
      </div>
    );
  }

  if (zone === 'trivial') {
    const data = specimens?.trivial;
    if (!data) return null;
    if (!locked) {
      if (data.total <= 0) return null;
      const pct = Math.min(100, Math.round((data.done / data.total) * 100));
      return (
        <div
          className={`${styles.specimen} ${styles.specimenTrivial} ${styles.specimenTrivialCompact}`}
          aria-hidden={hidden}
        >
          <div className={styles.specHead}>
            <span className={styles.specMono}>{t.specimen.trivialUnlocked(data.done, data.total)}</span>
            <span className={styles.specStat}>{pct}%</span>
          </div>
        </div>
      );
    }
    return (
      <div className={`${styles.specimen} ${styles.specimenTrivial}`} aria-hidden={hidden}>
        <div className={styles.keySingle}>
          <span className={styles.keyDot} aria-hidden="true" />
          <span className={styles.specMono}>
            {data.diagLeft > 0 ? t.specimen.trivialDiagReady(data.diagLeft) : t.specimen.trivialDiagDone}
          </span>
        </div>
      </div>
    );
  }

  if (zone === 'board') {
    return (
      <div className={`${styles.specimen} ${styles.specimenBoard}`} aria-hidden={hidden}>
        <div className={styles.boardRuleTop} aria-hidden="true" />
        <div className={styles.specHead}>
          <span className={styles.specMono}>{t.specimen.boardCallNo}</span>
        </div>
        <div className={styles.boardLine}>{t.specimen.boardDesc}</div>
      </div>
    );
  }

  // 05 Sealed：水合前 phase === null 时不臆造开放状态
  const sealed = specimens?.sealed;
  if (!sealed || sealed.phase === null) return null;
  const statusText =
    sealed.phase === 'before'
      ? t.specimen.sealedBefore
      : sealed.phase === 'ended'
        ? t.specimen.sealedEnded
        : sealed.unlocked
          ? t.specimen.sealedUnlocked(sealed.done, sealed.total)
          : t.specimen.sealedOpen;

  return (
    <div
      className={`${styles.specimen} ${styles.specimenSealed}`}
      data-sealed-state={sealed.phase}
      aria-hidden={hidden}
    >
      <div className={styles.specHead}>
        <span className={styles.specMono}>{t.specimen.sealedTag}</span>
      </div>
      <div className={styles.sealedStatus}>{statusText}</div>
    </div>
  );
}
