'use client';

// 设置页一级：堆叠功能卡（Classic / Grill / 9.0 Trivial / 标化题库 / 密卷）。
// 前牌完整、左右各露一张后牌的边缘，多出来的牌沉到居中的第三层；
// 点后牌转到前位，点前牌展开为配置面板。
//
// 全部卡面数据来自 zones.ts，这里不写单卡分支——卡的张数也一样，
// 槽位是按环形位次算出来的，加一张卡不需要动这个组件。

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useCardTilt } from '@/components/fx/useCardTilt';
import BusySpinner from '@/components/setup/BusySpinner';
import { playIntro } from '@/lib/intro';
import { useLang } from '@/lib/LangContext';
import examStyles from '../exam/Exam.module.css';
import { CardSpecimen, CoverParallax, type DeckSpecimens } from './CardCraft';
import styles from './Deck.module.css';
import { SNAP_MS, dragOffset, lockAxis, shouldTurn, type Axis } from './swipe';
import { TURN_MS, acceptsActivation, activationSource, type ActivationSource } from './turnGuard';
import { ZONES, coverVariant, ringOffset, slotForOffset, stepZone, zoneById, type SlotName, type ZoneId } from './zones';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

/** 槽位名 → 样式类。deep（五张牌起才用到）与第三层同位、整张淡出，见 Deck.module.css 的 .slotDeep */
const SLOT_CLASS: Record<SlotName, string> = {
  front: styles.slotFront,
  right: styles.slotRight,
  left: styles.slotLeft,
  back: styles.slotBack,
  deep: styles.slotDeep,
};

// 手势判定、跟手位移的阻尼、松手转不转牌：口径全在 ./swipe（纯函数），这里只管副作用

/**
 * 卡面印章的「盖章」动效放过一次的卡（本页内）。挂在模块上而不是组件 state 里：
 * deck 去配置 / 进度视图时会整个卸载，回来重新挂载，章不该每回来一次就再盖一遍。
 * 动效放完（animationend）才记上：转牌把它打断了，下次转到前位再盖。
 * 只读不写也不触发重渲染——下一次渲染自然摘掉动效类，终点就是静态的样子，摘掉不会跳
 */
const pressedStamps = new Set<ZoneId>();

/** 卡面印章：印面字（纯装饰，aria-hidden）+ 给读屏的那句话 */
export interface DeckStamp {
  glyph: string;
  label: string;
}

export interface DeckCharge {
  unlocked: boolean;
  /** 0–1 */
  progress: number;
  value: number;
  max: number;
}

interface Props {
  front: ZoneId;
  /** 转牌（不展开） */
  onFront: (id: ZoneId) => void;
  /** 展开前牌为配置面板；能不能展开由调用方判断 */
  onOpen: (id: ZoneId) => void;
  /** 每张卡右上角的状态徽章文案 */
  badges: Record<ZoneId, string>;
  /** 哪些区当前是锁定态 */
  locked: Record<ZoneId, boolean>;
  /**
   * 此刻进不去的区与原因（开放窗口外的密卷）。卡照样能转到前位看；前位时命中层念的就是这句原因，
   * 快速开始照样摆着但置灰（置灰由 quickStart.disabled 管）——与 locked 不同：
   * 锁着等密码 / 等充能的卡压根不摆快速开始
   */
  closed?: Partial<Record<ZoneId, string>>;
  /**
   * 压在封面上的印章（本期已封存的密卷：一枚朱红「封」）。有才画，没有的卡 DOM 与样式一个字都不变。
   * 印章本身 aria-hidden；label 转到前位时随卡名进播报、后位时挂在命中层的 aria-description 上
   * （前位命中层念的已经是 closed 那句原因，不重复）。第一次以前牌出现时盖一次章（≤ 400ms，只放一次）
   */
  stamps?: Partial<Record<ZoneId, DeckStamp>>;
  /** 覆盖卡面副文；给空/不传就用字典里的默认文案 */
  subs?: Partial<Record<ZoneId, string>>;
  charge: DeckCharge;
  /** 展开动画期间 deck 退场（280ms 后由调用方卸载） */
  leaving: boolean;
  /** 从配置面板返回时把焦点收回 deck；首次加载不抢焦点 */
  autoFocus: boolean;
  hint: string;
  /** 提示行上方的进度入口：一条可点的统计条 */
  progress: {
    label: string;
    onOpen: () => void;
  };
  diagnostic?: { label: string; onOpen: () => void };
  /** 五区卡面下半区的实时微件数据（经典比例尺 / 复烤炉温 / 9.0 双轨 / 密卷档案态） */
  specimens?: DeckSpecimens;
  /** 前牌上的快速开始：不进面板，直接用当前配置起考 */
  quickStart: {
    label: string;
    /** 会用哪套配置，一行说清 */
    summary: string;
    disabled: boolean;
    /** 正在开考（点下去到题目载入完成）：挂转圈与 aria-busy。防连点靠 disabled 与 start() 的重入守卫 */
    busy?: boolean;
    onStart: () => void;
  };
}

export default function CardDeck({
  front,
  onFront,
  onOpen,
  badges,
  locked,
  closed,
  stamps,
  subs,
  charge,
  leaving,
  autoFocus,
  hint,
  progress,
  diagnostic,
  specimens,
  quickStart,
}: Props) {
  const { t } = useLang();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stackRef = useRef<HTMLDivElement | null>(null);
  // 一次手势的起点：落指坐标与时刻、锁住的轴，以及落指那一刻量到的卡宽
  // （.stack 的宽就是 --card-w）。阻尼的上限按它算，跟手期间不再读布局
  const touchRef = useRef<{ x: number; y: number; t: number; axis: Axis; cardW: number } | null>(
    null,
  );
  /** 回弹类名的撤除定时器；一次松手最多排一个 */
  const snapRef = useRef(0);
  /** 跟手写 --drag 的帧合并：高刷屏一帧最多写一次 */
  const dragFrameRef = useRef(0);
  const dragPxRef = useRef(0);
  /** 缓存 .stack 布局宽（ResizeObserver 维护），避免 touchstart 紧跟按压态切类触发强制同步回流 */
  const cardWRef = useRef(0);
  /** 过阈值松手后的原子交接兜底：正常在 useLayoutEffect([front]) 里同帧摘掉，若外层拒切则兜底复位 */
  const handoffTimerRef = useRef(0);
  // 前牌随鼠标轻微倾斜（见 components/fx/useCardTilt）。ref 只挂在前牌的外层上：
  // 转牌时 React 把它从旧前牌摘下（那张就地回正）、挂到新前牌上，后牌永远不倾斜。
  // deck 退场的 280ms 里停用，展开动画期间牌面不再跟手
  const tiltRef = useCardTilt<HTMLDivElement>({ enabled: !leaving });

  const cancelDragFrame = () => {
    if (dragFrameRef.current) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = 0;
    }
  };

  const cancelHandoff = () => {
    if (handoffTimerRef.current) {
      window.clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = 0;
    }
  };

  /** 撤掉回弹类名与它的定时器（幂等） */
  const clearSnap = (node: HTMLElement) => {
    if (snapRef.current) {
      window.clearTimeout(snapRef.current);
      snapRef.current = 0;
    }
    node.classList.remove(styles.releasing);
  };

  /**
   * 收手复位。snap=true 时挂上 .releasing，让位移带一点过冲地弹回零（没过阈值的那次松手）；
   * snap=false 直接把位移与类名清干净——过阈值转牌时在 useLayoutEffect([front]) 里与新槽位同帧清，
   * 浏览器只算一次样式，牌不会在旧槽位先跳回零闪一帧再滑。
   * 回弹类名只在这次松手期间挂着：键盘 ←→ 与点牌转牌的补间一点不受影响
   */
  const clearDrag = ({ snap = false } = {}) => {
    cancelDragFrame();
    cancelHandoff();
    const node = stackRef.current;
    if (!node) return;
    clearSnap(node);
    for (const card of node.children) {
      (card as HTMLElement).style.removeProperty('--drag');
    }
    node.classList.remove(styles.dragging);
    if (!snap) return;
    node.classList.add(styles.releasing);
    // 补间走完就摘（多留 60ms 的余量，免得在最后一帧上掐掉）
    snapRef.current = window.setTimeout(() => {
      snapRef.current = 0;
      stackRef.current?.classList.remove(styles.releasing);
    }, SNAP_MS + 60);
  };

  /** 过阈值松手：保留当前已绘位移与 .dragging 等 React commit 新槽位；若外层未改 front 则有界兜底复位 */
  const armTurnHandoff = () => {
    cancelDragFrame();
    cancelHandoff();
    handoffTimerRef.current = window.setTimeout(() => {
      handoffTimerRef.current = 0;
      clearDrag();
    }, 80);
  };

  // 转牌守卫（./turnGuard）：记下最近一次转牌的时刻，之后 TURN_MS 内指针在卡上的点击一律不认
  // （命中层上键盘按的照常，见下）。前牌不论因何而变（点侧牌、键盘、横滑、页签换区、解锁自动转位），
  // 牌都要滑 TURN_MS，所以在 front 变了之后于提交前同一拍（useLayoutEffect）统一记一笔并原子清掉
  // 交接中的 --drag / .dragging / .releasing，绝不出现松手后旧槽位先弹回 0 闪一帧再切牌。
  const turnedAtRef = useRef(Number.NEGATIVE_INFINITY);
  const shownFrontRef = useRef(front);
  useLayoutEffect(() => {
    if (shownFrontRef.current === front) return;
    shownFrontRef.current = front;
    turnedAtRef.current = performance.now();
    clearDrag();
  }, [front]);
  const settled = (source?: ActivationSource) => acceptsActivation(turnedAtRef.current, performance.now(), { source });

  useEffect(() => {
    if (autoFocus) viewportRef.current?.focus();
  }, [autoFocus]);

  /**
   * 跟手位移直接写到 5 张 .card 节点上、走 rAF 合并（一帧最多写一次），不走 state：
   * 配合 globals.css 的 @property --drag (inherits: false)，写 --drag 只重算 5 张 .card，
   * 绝不把卡内 340+ 个 SVG/微件子节点拖进样式重算；五个槽位各按自己的景深系数读它
   * （见 Deck.module.css 的 --drag-side / --drag-back），高刷触屏跟手与视差既不触发重渲染也无样式风暴。
   */
  const trackDrag = (px: number) => {
    dragPxRef.current = px;
    if (dragFrameRef.current) return;
    dragFrameRef.current = window.requestAnimationFrame(() => {
      dragFrameRef.current = 0;
      const node = stackRef.current;
      if (!node) return;
      if (snapRef.current) clearSnap(node);
      const next = dragPxRef.current;
      node.classList.add(styles.dragging);
      for (const card of node.children) {
        (card as HTMLElement).style.setProperty('--drag', `${next}px`);
      }
    });
  };

  /**
   * 触屏按压态：手指按在前牌上时整牌轻轻下沉一点（只在 (hover: none) 的设备上，见 Deck.module.css）。
   * 和鼠标倾斜不打架——useCardTilt 只认精确指针，触屏上压根不挂
   */
  const setPressed = (on: boolean) => {
    stackRef.current?.classList.toggle(styles.pressing, on);
  };

  // 卸载时别留下悬着的定时器或帧回调（它会去碰已经摘掉的节点）
  useEffect(
    () => () => {
      if (snapRef.current) window.clearTimeout(snapRef.current);
      if (dragFrameRef.current) window.cancelAnimationFrame(dragFrameRef.current);
      if (handoffTimerRef.current) window.clearTimeout(handoffTimerRef.current);
    },
    [],
  );

  // 维护卡宽缓存：只在实际尺寸变化时量一次，touchstart 里直接读缓存、不因前序按压态切类触发强制同步布局；
  // 缺少 ResizeObserver 时不缓存，免得横竖屏切换后一直读到旧宽
  useEffect(() => {
    const node = stackRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      cardWRef.current = node.offsetWidth;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const rotate = (dir: number) => {
    clearDrag();
    // 焦点若停在前牌的快速开始上，转完那张就成了后牌、快速开始被收起（inert），
    // 焦点会掉回 <body>。先收回到牌堆容器，键盘用户接着按 ←→ / Enter 不迷路
    if (viewportRef.current && viewportRef.current !== document.activeElement &&
      viewportRef.current.contains(document.activeElement)) {
      viewportRef.current.focus();
    }
    onFront(stepZone(front, dir));
  };

  /* 键盘绑在容器上（tabIndex=0），不挂 window 监听：
     exam 相那套 A–H / 1–9 / Enter / ←→ / F 是全局监听，
     deck 只有在 setup 相才渲染，两边天然不碰面。 */
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      rotate(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      rotate(-1);
    } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      // 焦点在牌里的按钮上（快速开始）：Enter / 空格归按钮自己，别抢成「展开面板」——
      // 原先这里一律 preventDefault，键盘用户按快速开始得到的是面板
      if (target && target !== e.currentTarget && target.tagName === 'BUTTON') return;
      e.preventDefault();
      onOpen(front);
    }
  };

  /* 触屏横滑。注意：React 的 touchmove 是 passive 挂载的，
     在这里调 preventDefault 是空操作（Chrome 还会告警）——不要加。
     纵向滚动由 .viewport 的 touch-action: pan-y 交还浏览器，本来就不需要拦。 */
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) {
      // 第二根手指按下来（多指缩放之类）：这次手势不要了。位移也得复位——
      // 只把起点丢掉的话，牌会冻在刚才跟手的那个偏移上，直到下一次手势才回零（交叉审查 2026-11-19）。
      // 不带 snap，同 onTouchCancel：这不是一次「松手」，不该弹
      touchRef.current = null;
      setPressed(false);
      clearDrag();
      return;
    }
    if (handoffTimerRef.current) clearDrag();
    // 转牌补间（TURN_MS）未走完时不接新横滑：否则 .dragging 的 transition: none 会把半途中的 5 张牌
    // 瞬间拍回终点造成闪跳；纵向页面滚动由 .viewport 的 touch-action: pan-y 照常交给浏览器
    if (!settled()) {
      touchRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchRef.current = {
      x: t.clientX,
      y: t.clientY,
      t: e.timeStamp,
      axis: 'none',
      // 优先读 ResizeObserver 缓存的布局宽（--card-w 本身），未就绪时才退回读 offsetWidth；
      // 避免紧跟 .hit 按压态切类后在 touchstart 内触发强制同步布局，跟手期间更不再读布局
      cardW: cardWRef.current || (stackRef.current?.offsetWidth ?? 0),
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const start = touchRef.current;
    if (!start || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (start.axis === 'none') {
      start.axis = lockAxis(dx, dy);
      if (start.axis === 'none') return;
      // 锁上轴就撤按压态：横滑接下来由位移表达，纵滑是页面在滚（都不该再压着一张牌）
      setPressed(false);
    }
    if (start.axis !== 'x') return;
    trackDrag(dragOffset(dx, start.cardW));
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current;
    touchRef.current = null;
    setPressed(false);
    const t = e.changedTouches[0];
    const dx = start && t ? t.clientX - start.x : 0;
    const turn = !!start && start.axis === 'x' && !!t && shouldTurn(dx, e.timeStamp - start.t);
    if (!turn) {
      // 没过阈值的横滑松手挂 .releasing 橡皮筋弹回；纵滑 / 点击直接复位
      clearDrag({ snap: !!start && start.axis === 'x' });
      return;
    }
    // 过阈值转牌：保留最后已绘位移直到新 front 提交前的 useLayoutEffect 原子清除，
    // 避免慢帧下旧槽位先弹回 0 闪一帧再跳新槽位
    armTurnHandoff();
    onFront(stepZone(front, dx < 0 ? 1 : -1));
  };

  const onTouchCancel = () => {
    touchRef.current = null;
    setPressed(false);
    // 系统收走了手势（来电、通知、多指）：直接复位，不弹——这不是一次「松手」
    clearDrag();
  };

  /**
   * 按在前牌上（命中层）：挂按压态。快速开始按钮压在命中层之上，它的触摸不经过这里，
   * 按钮按下去不会连带整张牌下沉。刚转过牌的 TURN_MS 内不给反馈——那一下点击本来就不认
   * （见 ./turnGuard），给了反馈反而像是点得动
   */
  const onCardTouch = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || !settled()) return;
    setPressed(true);
  };

  const frontZone = zoneById(front);
  const frontStamp = stamps?.[front];

  return (
    <div
      className={`${styles.deck} ${leaving ? styles.deckLeaving : ''}`}
      // 转牌过渡的时长从守卫常量来：样式表里的槽位位移读 var(--turn-ms)，两边只有一个出处。
      // 松手回弹的时长同理，出处是 ./swipe 的 SNAP_MS
      style={
        {
          '--turn-ms': `${TURN_MS}ms`,
          '--snap-ms': `${SNAP_MS}ms`,
        } as CSSProperties
      }
    >
      <div className={styles.head}>
        <div className={styles.headTitle}>MCQ Test</div>
        <div className={styles.headSub}>{t.deck.headSub}</div>
      </div>

      <div
        ref={viewportRef}
        className={styles.viewport}
        role="group"
        aria-label={t.deck.groupAria}
        aria-roledescription="carousel"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      >
        <div ref={stackRef} className={styles.stack}>
          {ZONES.map((zone) => {
            const offset = ringOffset(zone.id, front);
            // 位次 → 槽位（规则在 zones.ts 的 slotForOffset，按牌的张数算，加卡不用回来改这里）
            const slot = SLOT_CLASS[slotForOffset(offset, ZONES.length)];
            const isFront = offset === 0;
            const openable = !zone.comingSoon && !locked[zone.id] && zone.quickStart;
            // 开放窗口外的区：快速开始照样摆着，置灰（用户方案）；锁定态那种是压根不摆
            const shut = !!closed?.[zone.id] && zone.quickStart;
            // 封面上的印章（本期已封存的密卷）。没有就什么都不多画
            const stamp = stamps?.[zone.id];
            return (
              <div
                key={zone.id}
                ref={isFront ? tiltRef : undefined}
                className={`${styles.card} ${slot}`}
                data-zone={zone.id}
                data-front={isFront ? 'true' : undefined}
                // 区色：前牌那圈彩色投影取它。投影本身不补间，只过渡一层伪元素的 opacity
                style={{ '--tint': zone.tint } as CSSProperties}
              >
                {/* 倾斜只作用在 .tilt 这一层（连同两圈投影），外层 .card 的槽位
                    transform（转牌、横滑跟手）一个字都不动；.face 是卡面本体
                    （边框、底色、圆角裁切；跟手高光只在封面里） */}
                <div className={styles.tilt}>
                  <div className={styles.face}>
                    {/* 用 backgroundImage 而不是 background 简写：简写会把样式表里的
                        background-size: cover 一并重置掉 */}
                    <div className={styles.coverBox} style={{ backgroundImage: zone.grad }}>
                      {/* 移动端 3× DPR 下强制选 640w 轻图（~1 MiB 解码），全量 eager 避免转牌瞬时解码闪白；
                          缺图（05 密卷）不输出 <source>，仍直接透出底层渐变兜底 */}
                      <picture className={styles.coverPicture}>
                        {zone.coverWidths && (
                          <>
                            <source
                              media="(max-width: 639px)"
                              srcSet={`${BASE_PATH}/cards/${coverVariant(zone.cover, zone.coverWidths[0])}`}
                            />
                            <source
                              media="(max-width: 1279px)"
                              srcSet={`${BASE_PATH}/cards/${coverVariant(zone.cover, zone.coverWidths[1])}`}
                            />
                          </>
                        )}
                        <img
                          className={styles.cover}
                          src={`${BASE_PATH}/cards/${zone.cover}`}
                          alt=""
                          fetchPriority={isFront ? 'high' : 'auto'}
                          loading="eager"
                          decoding="async"
                        />
                      </picture>
                      <CoverParallax zone={zone.id} locked={locked[zone.id]} />
                      {/* 跟手高光：只照封面图。.coverBox 里只放图和光，不放字 */}
                      <span className={styles.glare} aria-hidden="true" />
                    </div>
                    <span className={styles.faceCraft} aria-hidden="true" />
                    <span className={styles.seam} aria-hidden="true" />
                    {/* 编号与徽章落在封面上，但挂在 .face 上：.coverBox 是高光的混合隔离组，
                        放进去的字会随组先栅格、再随倾斜重采样而发虚（见 Deck.module.css） */}
                    <span className={styles.no} aria-hidden="true">
                      {zone.no}
                    </span>
                    <span
                      className={`${styles.badge} ${locked[zone.id] ? styles.badgeLocked : ''}${
                        stamp ? ` ${styles.badgeStamped}` : ''
                      }`}
                    >
                      {badges[zone.id]}
                    </span>
                    {/* 印章：与编号、徽章同一层（挂在 .face 上、不进 .coverBox，理由同上），压在封面中左，
                        不碰下面的卡名。纯装饰，读屏跳过；那句话在命中层与转牌播报里。
                        第一次以前牌出现时挂 .stampPress 盖一次章，放完记进 pressedStamps，之后静态 */}
                    {stamp && (
                      <span
                        className={`${styles.stamp} ${
                          isFront && !pressedStamps.has(zone.id) ? styles.stampPress : ''
                        }`}
                        aria-hidden="true"
                        onAnimationEnd={(e) => {
                          if (e.target === e.currentTarget) pressedStamps.add(zone.id);
                        }}
                      >
                        <span className={styles.stampGlyph}>{stamp.glyph}</span>
                      </span>
                    )}

                    <div className={styles.body}>
                      <div className={styles.title}>{t.zone.title[zone.id]}</div>
                      <div className={styles.sub}>{subs?.[zone.id] || t.zone.sub[zone.id]}</div>
                      <CardSpecimen
                        zone={zone.id}
                        specimens={specimens}
                        locked={locked[zone.id]}
                        isFront={isFront}
                      />
                      <span className={styles.spacer} />

                      {zone.unlockPath === 'progress' && (
                        <div className={styles.charge}>
                          {/* 视觉沿用 9.0 流光充电条；切库职责交给 deck 后，
                              它不再是按钮，降为纯展示（内层保留 progressbar 语义） */}
                          {/* Ready=已充满（流光 fill + 呼吸灯），Active=当前选中的题库范围。
                              改版后「选中」由前位表达，所以 Active 绑前位而不是解锁态，
                              两态才不会压成一态：在后位是「满电待命」，转到前位才整条亮起来。 */}
                          <div
                            className={`${examStyles.libraryCharge} ${
                              charge.unlocked ? examStyles.libraryChargeReady : ''
                            } ${charge.unlocked && isFront ? examStyles.libraryChargeActive : ''}`}
                          >
                            <span className={examStyles.libraryChargeLabel}>
                              <span className={examStyles.chargeLight} aria-hidden="true" />
                              {charge.unlocked
                                ? '9.0 Trivial'
                                : t.deck.chargeLabel(charge.value, charge.max)}
                            </span>
                            <span
                              className={examStyles.libraryChargeTrack}
                              role="progressbar"
                              aria-label={t.deck.chargeAria}
                              aria-valuemin={0}
                              aria-valuemax={charge.max}
                              aria-valuenow={Math.min(charge.value, charge.max)}
                            >
                              <span
                                className={examStyles.libraryChargeFill}
                                style={{ width: `${charge.progress * 100}%` }}
                              />
                            </span>
                          </div>
                        </div>
                      )}

                      {/* 快速开始：跳过配置面板，直接用当前配置起考。
                          即将开放 / 锁定的区不给这个入口。用 visibility 而不是条件渲染，
                          同一张卡在前位和后位的高度才一致，转牌时不会有布局跳动；
                          后牌上再加 inert：不可点、不可聚焦、读屏跳过——不单靠 visibility
                          这一条样式兜着（它哪天被改成 opacity: 0，按钮就又能点、能 Tab 到了） */}
                      {(openable || shut) && (
                        <div
                          className={`${styles.quick} ${isFront ? '' : styles.quickIdle}`}
                          aria-hidden={isFront ? undefined : true}
                          inert={isFront ? undefined : true}
                        >
                          {/* 带印章的卡（本期已封存）摘要行是那句原因，英文一行放不下「封存 + 明年再见」：
                              允许折行，不截成省略号（正文区本来就有 .spacer 留出的空） */}
                          <div className={`${styles.quickSummary}${stamp ? ` ${styles.quickSummaryWrap}` : ''}`}>
                            {quickStart.summary}
                          </div>
                          <button
                            type="button"
                            className={styles.quickBtn}
                            disabled={quickStart.disabled}
                            aria-busy={quickStart.busy || undefined}
                            aria-label={t.deck.quickAria(quickStart.summary)}
                            onClick={(e) => {
                              // 命中层是兄弟节点、不是祖先，本来也收不到这一下；
                              // 写出来是防止日后有人把按钮挪进 .hit 里
                              e.stopPropagation();
                              // 刚转到前位、牌还在滑：不认（见 ./turnGuard）。不传来源 = 键盘按的也一样等——
                              // 快速开始直接开考，转牌中途误触的代价比多按一次大
                              if (!settled()) return;
                              // 窗口外的区：置灰之外再挡一道，不靠调用方把 disabled 算对
                              if (shut) return;
                              // 直调，不包任何异步：requestFullscreen 认的是同步手势链
                              quickStart.onStart();
                            }}
                          >
                            {quickStart.busy && <BusySpinner />}
                            {quickStart.label}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 侧位标题：左右各一份，对齐写死（贴外侧），只在对应的侧位淡入；正文在非前位整块淡出。
                        转牌时只交叉淡变、从不改对齐，所以没有文字瞬跳（见 Deck.module.css）。
                        读屏已有正文与命中层上的卡名，这两份不念 */}
                    <div className={`${styles.sideTitle} ${styles.sideTitleL}`} aria-hidden="true">
                      {t.zone.title[zone.id]}
                    </div>
                    <div className={`${styles.sideTitle} ${styles.sideTitleR}`} aria-hidden="true">
                      {t.zone.title[zone.id]}
                    </div>

                    <button
                      type="button"
                      className={styles.hit}
                      tabIndex={-1}
                      aria-label={
                        !isFront
                          ? t.deck.frontAria(zone.no, t.zone.title[zone.id])
                          : // 锁定的 9.0 展开的是 Diagnostic 介绍页，不是配置面板，
                            // 读屏念出来的就该是它真正会做的事
                            zone.unlockPath === 'progress' && locked[zone.id]
                            ? t.deck.diagnosticAria(zone.no, t.zone.title[zone.id])
                            : // 窗口外的区按 Enter 只会弹原因，念的就是那句原因
                              closed?.[zone.id]
                              ? closed[zone.id]
                              : // 锁着的密卷展开的是密码面板
                                zone.unlockPath === 'password' && locked[zone.id]
                                ? t.deck.passwordAria(zone.no, t.zone.title[zone.id])
                                : // comingSoon 卡按 Enter 只会弹「即将开放」，念「展开配置」就是骗读屏
                                  zone.comingSoon
                                  ? t.block.comingSoon(t.zone.title[zone.id])
                                  : t.deck.openAria(zone.no, t.zone.title[zone.id])
                      }
                      // 带印章的后牌：名字念「05 密卷，转到前位」，印章那句话放在描述里（前牌念的就是 closed 那句，不重复）
                      aria-description={stamp && !isFront ? stamp.label : undefined}
                      // 触屏按压态只给前牌：后牌按下去是「转到前位」，牌自己还要滑过来，
                      // 再叠一层下沉只会糊成一团
                      onTouchStart={isFront ? onCardTouch : undefined}
                      onClick={(e) => {
                        // 转牌之后 TURN_MS 内指针点的不认：双击侧牌的第二下会落在滑过来的新前牌上。
                        // 键盘按的照常：鼠标点侧牌后焦点就停在这层上，紧接着按 Enter / 空格展开是有意的
                        if (!settled(activationSource(e))) return;
                        if (isFront) {
                          onOpen(zone.id);
                          return;
                        }
                        // 点侧牌就是转牌：当下就记上时刻，不等 front 变了之后的那次记录
                        turnedAtRef.current = performance.now();
                        onFront(zone.id);
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 进度入口。做题记录的统计与导入导出都在那后面，所以这条一直在，
          没有任何解锁门槛 */}
      <div className={styles.progressRow}>
        <button type="button" className={styles.progressBtn} onClick={progress.onOpen}>
          {progress.label}
        </button>
        {diagnostic && (
          <button type="button" className={styles.progressBtn} onClick={diagnostic.onOpen}>
            {diagnostic.label}
          </button>
        )}
      </div>

      <div className={styles.hintRow}>
        {/* --front-tint 只供 5 颗指示点读取，挂在 .dots 上而非 .deck 根节点，避免切牌时令整棵牌堆子树重算样式 */}
        <div
          className={styles.dots}
          style={{ '--front-tint': frontZone.tint } as CSSProperties}
          aria-hidden="true"
        >
          {ZONES.map((zone) => (
            <span
              key={zone.id}
              className={`${styles.dot} ${zone.id === front ? styles.dotOn : ''}`}
            />
          ))}
        </div>
        <div className={styles.hint} role="status">
          <span className={styles.srOnly}>
            {frontZone.no} {t.zone.title[frontZone.id]}
            {/* 前牌带印章：印章是 aria-hidden 的，那句话由这里念出来（转到它时听得到「已封存，期待明年再见」） */}
            {frontStamp && ` ${frontStamp.label}`}
          </span>
          {hint}
        </div>
        <div className={styles.keys}>
          {t.deck.keys}
          <span aria-hidden="true"> · </span>
          {/* 片头的重播入口（lib/intro）：链接的样子、按钮的语义（它不去别的页面），Tab 得到、Enter / 空格就播。
              把自己交过去：片头关了焦点回到这里（Safari 点按钮不给焦点，不能靠 activeElement） */}
          <button type="button" className={styles.introLink} onClick={(e) => playIntro(e.currentTarget)}>
            {t.intro.watch}
          </button>
        </div>
      </div>
    </div>
  );
}
