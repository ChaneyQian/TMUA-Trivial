'use client';

// 设置页（选区 deck / 配置面板 / 成绩回顾）底下的环境光：
//   a) 区色光晕：每区一层、三团超大 radial-gradient，换区靠两层 opacity 交叉淡变
//   b) 物理桌光与棉纸细纹：浅色按本地时刻分档的窗边光带、深色顶灯锥光、护眼暖晕
//   c) 坐标纸网格 + 五区专属数学矢量底图（圆规切线 / 锻炉等温场 / 极坐标星盘 / 编目栏线 / 玑镂防伪纹）
//   d) 光标聚光：鼠标附近的网格线与本区数学矢量同时被区色照亮（只给有鼠标的设备）
//
// 只在 setup / loading 两相挂载。考试与 Diagnostic 模拟的是正式机考，
// 那里不许出现任何环境光、网格或跟随光标的东西——挂载点见 ExamApp 的设置页分支。
//
// 性能纪律：
//   - 光斑是静态渐变，只用 transform 慢漂（合成器层），不上 blur 滤镜；
//   - 换区不去过渡渐变或几何路径本身，每区一层、只过渡 opacity；
//   - 聚光走 rAF 节流，只往本层元素上写 CSS 变量，不触发 React 重渲染；
//     透镜整体用 transform 平移、里层网格与数学矢量反向平移抵消，跟手全程不重绘。
//     聚光的监听、节流与收手都在 ./spotlight（attachSpotlight），这里只管挂与摘

import { memo, useEffect, useRef, useSyncExternalStore } from 'react';
import { ZONES, type ZoneId } from '@/components/deck/zones';
import styles from './Ambient.module.css';
import {
  attachSpotlight,
  getSpotlightMediaSnapshot,
  subscribeSpotlightMedia,
  tintVars,
} from './spotlight';
import { daylightSlot, FIELD_VIEWBOX, ZONE_FIELDS } from './zoneFields';

const FieldGeometry = memo(function FieldGeometry({ zone }: { zone: ZoneId }) {
  const field = ZONE_FIELDS[zone];
  return (
    <svg
      className={styles.fieldSvg}
      viewBox={FIELD_VIEWBOX}
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
    >
      <g className={styles.fieldSecondary}>
        {field.secondary.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </g>
      <g className={styles.fieldPrimary}>
        {field.primary.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </g>
      <g className={styles.fieldMarks}>
        {field.marks.map(([cx, cy], idx) => (
          <g key={idx} transform={`translate(${cx} ${cy})`}>
            <path d="M-7 0 L7 0 M0 -7 L0 7" />
            <circle cx="0" cy="0" r="2.2" />
          </g>
        ))}
      </g>
    </svg>
  );
});

const SERVER_SPOTLIGHT_SNAPSHOT = () => false;

export default function AmbientBackdrop({ zone }: { zone: ZoneId }) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const showLensField = useSyncExternalStore(
    subscribeSpotlightMedia,
    getSpotlightMediaSnapshot,
    SERVER_SPOTLIGHT_SNAPSHOT,
  );

  // 挂一次、卸载时摘：媒体条件（有没有鼠标、减动效）由 attachSpotlight 逐次现判并订阅变化，
  // 这里不在挂载时一锤定音
  useEffect(() => {
    const lens = lensRef.current;
    if (!lens) return;
    return attachSpotlight(lens);
  }, []);

  // 按本地时刻写一次自然光时段到自身节点（不进 React state，不碰 html/body）
  useEffect(() => {
    const root = backdropRef.current;
    if (!root) return;
    root.dataset.daylight = daylightSlot(new Date().getHours());
  }, []);

  return (
    <div ref={backdropRef} className={styles.backdrop} data-zone={zone} style={tintVars(zone)} aria-hidden="true">
      {/* 每区一层、各带自己的区色，当前区那层 opacity 1。换区时新旧两层同时过渡，
          颜色就平滑地换过去了；快速连切时每层各走各的淡变，不会出现某层半透明时
          被就地改色的硬切 */}
      {ZONES.map((z) => (
        <div
          key={z.id}
          className={`${styles.glow} ${z.id === zone ? styles.glowOn : ''}`}
          data-zone={z.id}
          style={tintVars(z.id)}
        >
          <span className={`${styles.spot} ${styles.spotA}`} />
          <span className={`${styles.spot} ${styles.spotB}`} />
          <span className={`${styles.spot} ${styles.spotC}`} />
        </div>
      ))}
      <div className={styles.deskLight} />
      <div className={styles.paperGrain} />
      <div className={styles.grid} />
      {ZONES.map((z) => (
        <div
          key={z.id}
          className={`${styles.field} ${z.id === zone ? styles.fieldOn : ''}`}
          data-zone={z.id}
          style={tintVars(z.id)}
        >
          <FieldGeometry zone={z.id} />
        </div>
      ))}
      {/* 透镜在最外层之内：它的线与矢量读的 --tint 就是上面按当前区写的那一份；
          触屏 / 减动效下跳过透镜内 SVG 树渲染，避免移动端切卡时白白协调一份隐藏矢量 */}
      <div ref={lensRef} className={styles.lens}>
        <div className={styles.lensGrid} />
        {showLensField && (
          <div className={styles.lensField}>
            <FieldGeometry zone={zone} />
          </div>
        )}
      </div>
    </div>
  );
}
