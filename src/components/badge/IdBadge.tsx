'use client';

// 工牌展示：首登时挂绳吊着工牌落下 → 之后收成舞台左上角的横向迷你工牌 → 点迷你工牌再取出。
// 工牌本体是独立浮层（不嵌在题库展示卡里），翻开后变成左右双页：左联系方式、右赞助。
//
// P8-B（2026-09）：正面做成实体证件——CR80 竖版比例、切边 + 倒角高光、冲孔 + 金属鸭嘴扣、
// 证件式字段、微缩印字防伪线、右下角全息贴片；随指针轻倾 ±8°，指针停住约 0.9 秒就回平
// （倾斜中的字会发软，读字时指针通常是停着的）。背面原生排版，二维码只留码区本身。

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCardTilt } from '@/components/fx/useCardTilt';
import { afterIntro } from '@/lib/intro';
import { holdOverlay } from '@/lib/overlay';
import { BADGE_SEEN_KEY as SEEN_KEY } from '@/lib/storage';
import { badgeStops, onBadgeKey } from './focusTrap';
import {
  flipProgress, isLongPress, lanyardPull, lockGestureAxis, shouldCommitFlip, shouldStowPull,
  type GestureAxis,
} from './gesture';
import styles from './IdBadge.module.css';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

/** 工牌上的身份信息，要改文案只动这里 */
const IDENTITY = {
  org: 'MCQ TEST',
  name: 'Chaney Qian',
  title: '数学爱好者',
  team: 'COMPETITION COACH',
  location: 'Zhejiang',
  // 构建期注入（见 next.config.ts），每次部署自动更新
  serial: `Last Update ${process.env.NEXT_PUBLIC_BUILD_DATE || ''}`.trim(),
};

/** 证件式字段：小标签 + 值。值沿用上面的身份信息，不另写 */
const FIELDS = [
  { label: 'ROLE', value: IDENTITY.team },
  { label: 'REGION', value: IDENTITY.location },
];

/**
 * 背面两页的文字：逐字转写自原来那两张截图（微信名片、赞赏码），不改写、不增删。
 * 昵称第二字按像素与候选字形比对为「栉」（U+6809）。赞赏码那句的引号是原图里的直引号，
 * 原图在「~」后折行，这里照样分两行
 */
const CONTACT = {
  nickname: '桔栉',
  region: 'Zhejiang Hangzhou',
  hint: 'Scan QR code to add me as a friend',
};
const TIP = {
  quote: ['"赞助将全额用于维持cc max5x订阅~', '感谢大家"'],
  caption: "桔栉's Tip Code",
};

/** 挂绳织带与防伪线上的重复印字（纯装饰，读屏不念） */
const STRAP_PRINT = 'MCQ TEST · TMUA · '.repeat(14);
const MICROPRINT = 'TMUA · MAT · STEP · '.repeat(9);

const ASSETS = {
  avatar: `${BASE_PATH}/badge/avatar.jpg`,
  // 两张码都是从最初入库的原始截图（1095b41，960×1418 / 1213×1213）里裁出的精确子区域：
  // 不改色、不重绘、不缩放，<img> 的宽高即文件像素。显示时一律是缩小（见测试里的 SHA-256 钉子）
  contact: `${BASE_PATH}/badge/contact-code.png`,
  tip: `${BASE_PATH}/badge/tip-code.png`,
};

// 动画时长，和 CSS 里的 keyframes / transition 一一对应，改一处要改两处
const DROP_MS = 1450;
const FOLD_MS = 640;
const FLY_MS = 700;

/** 正面随指针倾斜：±8°；指针停住这么久就回平（见 useCardTilt 的 settleMs） */
const TILT_DEG = 8;
const SETTLE_MS = 900;

type FocusPage = 'contact' | 'tip' | null;
type Source = 'pointer' | 'keyboard';
type Drag = {
  id: number;
  spread: HTMLDivElement;
  maxDist: number;
  host: HTMLDivElement;
  axis: GestureAxis;
  frame: number | null;
  x: number;
  y: number;
  start: number;
  span: number;
  value: number;
  samples: { x: number; y: number; time: number }[];
};

type Stage = 'stowed' | 'dropping' | 'resting' | 'flying';

/** 程序聚焦时不亮焦点环（FocusOptions.focusVisible，TS 的 DOM 库还没收录这个字段） */
const QUIET_FOCUS: FocusOptions & { focusVisible?: boolean } = { focusVisible: false };

/**
 * 头带上的坐标纸与函数曲线，呼应经典区封面。viewBox 是 300 × 100，头带本身是 300u × 104u：
 * 按 SVG 默认的 xMidYMid meet 等比缩放（1 个 viewBox 单位 = 1u），上下各留 2u 空白，不拉伸
 */
function BandArt() {
  return (
    <svg className={styles.bandArt} viewBox="0 0 300 100" aria-hidden="true" focusable="false">
      <path className={styles.bandAxis} d="M0 66H300M58 0V100" />
      <path
        className={styles.bandCurve}
        d="M-4 88C22 88 36 42 70 40S118 78 152 74S200 22 236 24S286 58 304 60"
      />
      <circle className={styles.bandDot} cx="70" cy="40" r="2.6" />
      <circle className={styles.bandDot} cx="152" cy="74" r="2.6" />
      <circle className={styles.bandDot} cx="236" cy="24" r="2.6" />
    </svg>
  );
}

/** A folded page and a page outside the single-page view are both inaccessible. */
function InnerPage({ zoomHidden, ...props }: React.ComponentProps<'div'> & { zoomHidden: boolean }) {
  return <div {...props} aria-hidden={zoomHidden || props['aria-hidden']} />;
}

export default function IdBadge() {
  const [stage, setStage] = useState<Stage>('stowed');
  const [opened, setOpened] = useState(false);

  const [focusPage, setFocusPage] = useState<FocusPage>(null);
  const [stowing, setStowing] = useState(false);
  const stowingRef = useRef(false);
  const foldUntil = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const pressStart = useRef<number | null>(null);
  const contactRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLButtonElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const switchRef = useRef<HTMLButtonElement>(null);
  const ribbonRef = useRef<HTMLButtonElement | null>(null);
  const badgeRef = useRef<HTMLButtonElement | null>(null);
  const stowRef = useRef<HTMLButtonElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const reducedRef = useRef(false);
  /** 这次落下是首登自动落下（没有任何用户操作）还是点迷你工牌取出 */
  const autoDropRef = useRef(false);

  // 只在静止挂着、且合着（正面朝外）时跟手；落下 / 收起的摆动里不叠倾斜。
  // 减动效、没有悬停的设备、光效关着时钩子自己一个监听都不挂
  const tiltRef = useCardTilt<HTMLDivElement>({
    maxDeg: TILT_DEG,
    settleMs: SETTLE_MS,
    enabled: stage === 'resting' && !opened,
  });

  const after = useCallback((ms: number, run: () => void) => {
    const id = window.setTimeout(run, reducedRef.current ? 0 : ms);
    timersRef.current.push(id);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      reducedRef.current = media.matches;
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // 首登才主动落下；之后默认收着，靠迷你工牌召回。
  // 首次进站的片头在播时先等它关（lib/intro 的 afterIntro）：两层整屏遮罩不叠在一起；片头不自动播时立刻照旧
  useEffect(
    () =>
      afterIntro(() => {
        let seen = true;
        try {
          seen = !!localStorage.getItem(SEEN_KEY);
          if (!seen) localStorage.setItem(SEEN_KEY, '1');
        } catch {}
        if (seen) return;
        autoDropRef.current = true;
        setStage('dropping');
        after(DROP_MS, () => setStage('resting'));
      }),
    [after],
  );

  const show = useCallback(() => {
    if (stage !== 'stowed' || stowingRef.current) return;
    clearTimers();
    autoDropRef.current = false;
    setFocusPage(null);
    setOpened(false);
    setStage('dropping');
    after(DROP_MS, () => setStage('resting'));
  }, [after, clearTimers, stage]);

  const visible = stage !== 'stowed';
  const interactive = !stowing && (stage === 'resting' || stage === 'dropping');

  const settleFrame = useRef<number | null>(null);
  const clearSettling = useCallback(() => {
    if (settleFrame.current !== null) cancelAnimationFrame(settleFrame.current);
    settleFrame.current = null;
    if (stageRef.current) delete stageRef.current.dataset.zoomSettling;
  }, []);

  function focusOptions(source: Source): FocusOptions {
    return source === 'pointer' ? { ...QUIET_FOCUS, preventScroll: true } : { preventScroll: true };
  }

  const cancelDrag = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    suppressClick.current = true;
    // Even an abandoned peel needs time to settle before a subsequent retract.
    if (drag.host.dataset.gesture === 'flip' && drag.value > 0) {
      foldUntil.current = performance.now() + FOLD_MS;
    }
    if (drag.frame !== null) cancelAnimationFrame(drag.frame);
    if (drag.spread.hasPointerCapture?.(drag.id)) drag.spread.releasePointerCapture(drag.id);
    delete drag.host.dataset.gesture;
    drag.host.style.removeProperty('--flip-p');
    drag.host.style.removeProperty('--pull-y');
  }, []);

  const cancelPointer = useCallback((e: { pointerId: number }) => {
    if (dragRef.current?.id === e.pointerId) cancelDrag();
  }, [cancelDrag]);

  useEffect(() => {
    if (!visible) return;
    // React handles releases inside the spread before they bubble to window.
    window.addEventListener('pointerup', cancelPointer);
    window.addEventListener('pointercancel', cancelPointer);
    window.addEventListener('blur', cancelDrag);
    document.addEventListener('visibilitychange', cancelDrag);
    return () => {
      clearSettling();
      window.removeEventListener('pointerup', cancelPointer);
      window.removeEventListener('pointercancel', cancelPointer);
      window.removeEventListener('blur', cancelDrag);
      document.removeEventListener('visibilitychange', cancelDrag);
      cancelDrag();
    };
  }, [visible, cancelDrag, cancelPointer, clearSettling]);

  const stow = useCallback((source: Source = 'keyboard') => {
    if (stowingRef.current || stage === 'stowed' || stage === 'flying') return;
    stowingRef.current = true;
    setStowing(true);
    cancelDrag();
    clearTimers();
    clearSettling();
    const active = document.activeElement;
    if (active && (active.closest('[data-code]') || active === actionRef.current || active === switchRef.current)) {
      const card = badgeRef.current;
      card?.focus(focusOptions(source));
    }
    setFocusPage(null);
    setOpened(false);
    // A separate close action may already have started the fold.
    const delay = opened ? FOLD_MS : Math.max(0, foldUntil.current - performance.now());
    after(delay, () => {
      setStage('flying');
      after(FLY_MS, () => {
        setStage('stowed');
        stowingRef.current = false;
        setStowing(false);
        if (source === 'keyboard') ribbonRef.current?.focus();
        else ribbonRef.current?.focus(QUIET_FOCUS);
      });
    });
  }, [after, cancelDrag, clearSettling, clearTimers, opened, stage]);

  const toggle = useCallback((source: Source) => {
    if (!interactive || stowingRef.current || dragRef.current) return;
    clearSettling();
    if (opened && document.activeElement !== stowRef.current) {
      const card = badgeRef.current;
      card?.focus(focusOptions(source));
    }
    if (stage === 'dropping') {
      clearTimers();
      setStage('resting');
      // Finish the two synchronized drops and reveal the newly tabbable actions.
      for (const node of stageRef.current?.children ?? []) {
        for (const animation of node.getAnimations?.() ?? []) animation.finish();
      }
    }
    foldUntil.current = opened ? performance.now() + FOLD_MS : 0;
    setFocusPage(null);
    setOpened(!opened);
  }, [clearSettling, clearTimers, interactive, opened, stage]);

  const zoom = useCallback((page: FocusPage, source: Source) => {
    if (!opened || !interactive || stowingRef.current || dragRef.current) return;
    // Never leave focus on a code that is about to be hidden or a removed pill.
    const active = document.activeElement;
    if ((!page && active === switchRef.current) || (page && active?.closest?.('[data-code]'))) {
      actionRef.current?.focus(focusOptions(source));
    }
    clearSettling();
    // Paint the resized spread once before restoring the normal fold transitions.
    if (focusPage && !page && stageRef.current) {
      stageRef.current.dataset.zoomSettling = '';
      settleFrame.current = requestAnimationFrame(() => {
        settleFrame.current = requestAnimationFrame(clearSettling);
      });
    }
    setFocusPage(page);
  }, [clearSettling, focusPage, interactive, opened]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      const extras = [contactRef.current, tipRef.current, switchRef.current, actionRef.current];
      const exitZoom = () => {
        cancelDrag();
        zoom(null, 'keyboard');
      };
      onBadgeKey(
        e,
        badgeStops(stage, badgeRef.current, stowRef.current, extras),
        document.activeElement,
        focusPage ? exitZoom : stow,
        {
          onLeft: () => focusPage ? zoom('contact', 'keyboard') : !opened && toggle('keyboard'),
          onRight: () => focusPage ? zoom('tip', 'keyboard') : opened && toggle('keyboard'),
        },
      );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, stow, stage, opened, focusPage, zoom, toggle, cancelDrag]);

  // Capture before the spread so a second finger anywhere on the backdrop
  // cancels the first gesture. A new primary press resets click suppression.
  function onPointerDownCapture(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current || !e.isPrimary) {
      cancelDrag();
      suppressClick.current = true;
    } else if (e.button === 0) {
      pressStart.current = e.timeStamp;
      suppressClick.current = false;
    }
  }

  function onClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (!e.detail) return; // Keyboard and assistive technology activations.
    const elapsed = pressStart.current === null ? 0 : e.timeStamp - pressStart.current;
    pressStart.current = null;
    if (suppressClick.current) {
      e.stopPropagation();
      return;
    }
    if ((e.target as Element).closest('[data-spread]') &&
        (isLongPress(elapsed) || Boolean(window.getSelection()?.toString().trim()))) {
      e.stopPropagation();
    }
  }

  // Keep native image taps and long-press menus targeted at the original element.
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const host = stageRef.current;
    if (!host || !interactive || stowingRef.current || !e.isPrimary || e.button !== 0 || suppressClick.current) return;
    const target = e.target as Element;
    if (target.closest('[data-selectable]')) {
      suppressClick.current = true;
      return;
    }
    dragRef.current = {
      id: e.pointerId, spread: e.currentTarget, maxDist: 0, host, axis: 'none', frame: null,
      x: e.clientX, y: e.clientY, start: e.timeStamp, span: e.currentTarget.offsetWidth / 2,
      samples: [], value: 0,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.maxDist = Math.max(d.maxDist, Math.hypot(dx, dy));
    d.samples.push({ x: e.clientX, y: e.clientY, time: e.timeStamp });
    while (d.samples[0].time < e.timeStamp - 90) d.samples.shift();
    if (d.axis === 'none') {
      if (isLongPress(e.timeStamp - d.start) || window.getSelection()?.toString().trim()) return;
      d.axis = lockGestureAxis(dx, dy);
      if (d.axis !== 'none' && !d.spread.hasPointerCapture?.(e.pointerId)) {
        d.spread.setPointerCapture(e.pointerId);
      }
    }
    if (d.axis === 'none' || (focusPage && d.axis === 'flip')) return;
    d.value = d.axis === 'flip' ? flipProgress(dx, opened, d.span) : lanyardPull(dy);
    if (d.frame !== null) return;
    d.frame = requestAnimationFrame(() => {
      d.frame = null;
      d.host.dataset.gesture = d.axis;
      if (d.axis === 'flip') d.host.style.setProperty('--flip-p', String(d.value));
      else d.host.style.setProperty('--pull-y', d.value + 'px');
    });
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const elapsed = e.timeStamp - d.start;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.maxDist = Math.max(d.maxDist, Math.hypot(dx, dy));
    cancelDrag();
    if (d.axis === 'none') {
      suppressClick.current = isLongPress(elapsed) || d.maxDist >= 12;
      return;
    }
    // A pause before release should cancel flick velocity.
    const from = elapsed <= 90 ? { x: d.x, y: d.y, time: d.start }
      : d.samples.find(sample => sample.time >= e.timeStamp - 90);
    const dt = from ? Math.max(1, e.timeStamp - from.time) : 1;
    const vx = from ? (e.clientX - from.x) / dt : 0;
    const vy = from ? (e.clientY - from.y) / dt : 0;
    if (d.axis === 'pull') {
      if (shouldStowPull(dy, vy)) stow('pointer');
    } else if (focusPage) {
      if (Math.abs(dx) >= 34 || Math.abs(vx) >= 0.35) zoom(dx < 0 ? 'tip' : 'contact', 'pointer');
    } else if (shouldCommitFlip(flipProgress(dx, opened, d.span), vx, opened)) {
      toggle('pointer');
    }
  }

  // 浮层在屏上（落下、挂着、收起途中）就在 <html> 上挂遮罩标记（lib/overlay）：身后设置页的光标聚光
  // 熄灯、无限循环动画暂停——浮层的整屏 backdrop-filter 要随身后每一帧变化重算，而这时它们都看不见
  useEffect(() => {
    if (!visible) return;
    return holdOverlay();
  }, [visible]);

  // 浮层期间锁掉背景滚动，否则滚轮会推动身后的设置页
  useEffect(() => {
    if (!visible) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [visible]);

  // 焦点移进浮层（模态对话框的本分）。首登自动落下时页面上还没有任何操作，
  // 浏览器会把这次程序聚焦当成键盘聚焦、亮起焦点环——一圈贴着卡边的光圈读起来像卡的描边。
  // 那一次静默聚焦；键盘用户一按键焦点环照常出现，点迷你工牌取出则交给浏览器自己判断
  useEffect(() => {
    if (stage === 'resting') badgeRef.current?.focus(autoDropRef.current ? QUIET_FOCUS : undefined);
  }, [stage]);

  return (
    <>
      <button
        ref={ribbonRef}
        type="button"
        className={styles.ribbon}
        onClick={show}
        aria-expanded={visible}
        aria-label={visible ? '工牌已取出' : '取出作者工牌'}
        title="作者工牌"
      >
        <span className={styles.passSpine} aria-hidden="true">
          <span className={styles.passSlot} />
        </span>
        <span className={styles.passBody} aria-hidden="true">
          <img
            className={styles.passAvatar}
            src={ASSETS.avatar}
            width={26}
            height={26}
            alt=""
            draggable={false}
          />
          <span className={styles.passLabel}>ID</span>
        </span>
      </button>

      {visible && (
        <div
          className={`${styles.overlay} ${stage === 'flying' ? styles.overlayLeaving : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="作者工牌"
          onPointerDownCapture={onPointerDownCapture}
          onClickCapture={onClickCapture}
          onClick={() => stow('pointer')}
        >
          <div
            ref={stageRef}
            className={`${styles.stage} ${opened ? styles.stageOpen : ''} ${focusPage ? styles.stageZoom : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
            <span className={styles.lanyard} aria-hidden="true">
              {/* 两股织带从上方分开、向下收进压扣：绕颈挂绳本来就是一个环，
                  画成一根竖条会像电线。压扣下挂一只开口圈，圈上吊鸭嘴扣，扣舌插进卡顶的冲孔 */}
              <span className={`${styles.strap} ${styles.strapLeft}`}>
                <span className={styles.strapPrint}>{STRAP_PRINT}</span>
              </span>
              <span className={`${styles.strap} ${styles.strapRight}`}>
                <span className={styles.strapPrint}>{STRAP_PRINT}</span>
              </span>
              <span className={styles.ring} />
              <span className={styles.crimp} />
              <span className={styles.clip} />
              {/* 鸭嘴扣高出卡顶的那一截的点击区（透明）：扣件本身不收指针，见 .clipGrip */}
              <span className={styles.clipGrip} />
            </span>

            <div className={styles.flyer}>
              <div className={styles.fit}>
                {/* 翻开后正面朝里，卡片按钮的背面收不到点击，
                    所以整个跨页兜住 toggle：合上/翻开都点得动 */}
                <div
                  className={`${styles.spread} ${opened ? styles.spreadOpen : ''} ${
                    focusPage === 'contact' ? styles.spreadZoomContact : focusPage === 'tip' ? styles.spreadZoomTip : ''
                  }`}
                  data-spread
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={cancelPointer}
                  onLostPointerCapture={(e) => {
                    // Touch transfers implicit capture from the image to the spread at lock.
                    if (e.target === e.currentTarget) cancelPointer(e);
                  }}
                  onContextMenu={cancelDrag}
                  onClick={() => focusPage ? zoom(null, 'pointer') : toggle('pointer')}
                >
                  {/* 右页：常驻，合上时被左翼盖住。合着时读屏也不念（看不见的就不念） */}
                  <InnerPage
                    className={`${styles.page} ${styles.rightPage}`}
                    aria-hidden={opened ? undefined : true}
                    zoomHidden={focusPage === 'contact'}
                  >
                    <div className={styles.back}>
                      <span className={styles.spineRight} aria-hidden="true" />
                      <span className={styles.backBand}>赞助 · TIP</span>
                      <span className={styles.backBody}>
                        <button
                          type="button"
                          data-code="tip"
                          ref={opened && !focusPage ? tipRef : null}
                          className={styles.zoomBtn}
                          tabIndex={opened && !focusPage ? 0 : -1}
                          aria-label={focusPage ? '返回双页' : '放大微信赞助码'}
                          onClick={(e) => {
                            e.stopPropagation();
                            zoom(focusPage ? null : 'tip', e.detail ? 'pointer' : 'keyboard');
                          }}
                        >
                          <img
                            className={`${styles.code} ${styles.codeTip}`}
                            src={ASSETS.tip}
                            width={648}
                            height={648}
                            alt="微信赞助码"
                            draggable={false}
                          />
                        </button>
                        <span className={styles.quote}>
                          {TIP.quote[0]}
                          <br />
                          {TIP.quote[1]}
                        </span>
                        <span className={styles.backCaption}>{TIP.caption}</span>
                      </span>
                      <span className={styles.backMicro} aria-hidden="true">
                        {MICROPRINT}
                      </span>
                    </div>
                  </InnerPage>

                  {/* 左翼：绕右边缘（书脊）翻转。合上=正面工牌，翻开=联系方式 */}
                  <div className={`${styles.page} ${styles.leaf} ${opened ? styles.leafOpen : ''}`}>
                    <InnerPage
                      className={`${styles.face} ${styles.faceInner}`}
                      aria-hidden={opened ? undefined : true}
                      zoomHidden={focusPage === 'tip'}
                    >
                      <div className={styles.back}>
                        <span className={styles.spineLeft} aria-hidden="true" />
                        <span className={styles.backBand}>联系 · WECHAT</span>
                        <span className={styles.backBody}>
                          <span data-selectable className={styles.nickname}>{CONTACT.nickname}</span>
                          <span data-selectable className={styles.region}>{CONTACT.region}</span>
                          <button
                            type="button"
                            data-code="contact"
                            ref={opened && !focusPage ? contactRef : null}
                            className={styles.zoomBtn}
                            tabIndex={opened && !focusPage ? 0 : -1}
                            aria-label={focusPage ? '返回双页' : '放大微信联系码'}
                            onClick={(e) => {
                              e.stopPropagation();
                              zoom(focusPage ? null : 'contact', e.detail ? 'pointer' : 'keyboard');
                            }}
                          >
                            <img
                              className={`${styles.code} ${styles.codeContact}`}
                              src={ASSETS.contact}
                              width={801}
                              height={801}
                              alt="微信联系方式二维码"
                              draggable={false}
                            />
                          </button>
                          <span className={styles.backCaption}>{CONTACT.hint}</span>
                        </span>
                        <span className={styles.backMicro} aria-hidden="true">
                          {MICROPRINT}
                        </span>
                      </div>
                    </InnerPage>

                    <div className={`${styles.face} ${styles.faceOuter}`}>
                      {/* 倾斜钩子挂在这层：它不转，只收指针、量尺寸、挂变量；给景深。
                          真正倾斜的是里面的卡（量正在倾斜的那层，倾角会追着自己跑） */}
                      <div ref={tiltRef} className={styles.tiltHost}>
                        <button
                          ref={badgeRef}
                          type="button"
                          className={styles.card}
                          onClick={(e) => {
                            e.stopPropagation(); // 免得跨页的 toggle 再翻一次
                            const source = e.detail ? 'pointer' : 'keyboard';
                            if (focusPage) zoom(null, source);
                            else toggle(source);
                          }}
                          aria-expanded={opened}
                          aria-label={focusPage ? '返回双页' : opened ? '合上工牌' : '翻开工牌，查看联系方式与赞助码'}
                        >
                          <span className={styles.band}>
                            <BandArt />
                            <span className={styles.org}>{IDENTITY.org}</span>
                            <span className={styles.punch} aria-hidden="true" />
                            <span className={styles.chip} aria-hidden="true" />
                          </span>

                          <span className={styles.photoFrame}>
                            <img className={styles.photo} draggable={false} src={ASSETS.avatar} alt="作者卡通形象" />
                          </span>

                          <span className={styles.name}>{IDENTITY.name}</span>
                          <span className={styles.title}>{IDENTITY.title}</span>

                          <span className={styles.fields}>
                            {FIELDS.map((field) => (
                              <span key={field.label} className={styles.field}>
                                <span className={styles.fieldLabel}>{field.label}</span>
                                <span className={styles.fieldValue}>{field.value}</span>
                              </span>
                            ))}
                          </span>

                          <span className={styles.microprint} aria-hidden="true">
                            {MICROPRINT}
                          </span>

                          <span className={styles.foot}>
                            <span className={styles.idBlock}>
                              <span className={styles.barcode} aria-hidden="true" />
                              <span className={styles.serial}>{IDENTITY.serial}</span>
                            </span>
                            <span className={styles.holo} aria-hidden="true" />
                          </span>

                          <span className={styles.sheen} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.hintRow}>
              <span className={styles.hint}>
                {focusPage ? '← → 切码 · 点页面返回双页' : opened ? '点击二维码放大 · 右滑合上' : '点击或左滑翻开 · 上滑收起'}
              </span>
              {focusPage && (
                <button ref={switchRef} type="button" className={styles.actionBtn}
                  onClick={(e) => zoom(focusPage === 'contact' ? 'tip' : 'contact', e.detail ? 'pointer' : 'keyboard')}>
                  {focusPage === 'contact' ? '赞助码' : '联系码'}
                </button>
              )}
              {opened && (
                <button ref={actionRef} type="button" className={styles.actionBtn}
                  onClick={(e) => {
                    const source = e.detail ? 'pointer' : 'keyboard';
                    if (focusPage) zoom(null, source);
                    else toggle(source);
                  }}>
                  {focusPage ? '返回双页' : '合上工牌'}
                </button>
              )}
              <button ref={stowRef} type="button" className={styles.stowBtn}
                onClick={(e) => stow(e.detail ? 'pointer' : 'keyboard')}>
                收起工牌
              </button>
            </div>
          </div>
        </div>
      )}

      <span className={styles.srOnly} role="status">
        {!visible ? '工牌已收起' : focusPage === 'contact' ? '已放大微信联系码'
          : focusPage === 'tip' ? '已放大微信赞助码' : opened ? '工牌已翻开' : '工牌已取出'}
      </span>
    </>
  );
}
