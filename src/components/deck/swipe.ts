// 触屏横滑的手感换算（P12，用户 2026-11-01「手机上大厅卡组的跟手拖动手感」，Design §17-B 第 6 条）。
//
// 纯函数、不碰 DOM、不碰 React，node --test 直接测。三件事：
//   1. 锁轴（lockAxis）：8px 死区内不认方向——点击不该被误判成滑动，纵向滑走的是页面
//   2. 跟手位移（dragOffset）：非线性阻尼。小位移 1:1（手指直接操控，牌必须贴着手走），
//      越拖越沉，渐近封顶在卡宽的 40%，再怎么拽也到不了容器边
//   3. 松手判定（shouldTurn）：滑够 40px，或甩得比 0.35px/ms 快，就转牌
//
// 副作用（写 --drag、挂类名、排回弹的定时器）在 CardDeck.tsx。回弹时长 SNAP_MS 由组件写成
// --snap-ms 交给样式表（同 TURN_MS → --turn-ms 的体例），两边只有一个出处。

/** 手势判定的死区（px）：这之内既不锁轴也不动牌 */
export const SWIPE_DEAD_ZONE = 8;

/** 松手即转牌的位移阈值（px） */
export const SWIPE_DISTANCE = 40;

/** 松手即转牌的甩手速度（px/ms） */
export const SWIPE_VELOCITY = 0.35;

/**
 * 跟手位移的上限：占卡宽的比例。渐近值——拖多远都只是逼近，永远不等于它，
 * 所以牌不会撞到一个硬停点。0.4 的来历：窄屏露边是 0.16 卡宽，
 * 位移到 0.4 卡宽时前牌已经让开两倍多的露边、要上前的那张露出大半，意思足够清楚；
 * 再多就会把第三层也从前牌背后拽出来（见 Deck.module.css 的 --drag-back）
 */
export const DRAG_LIMIT_FRAC = 0.4;

/**
 * 严丝合缝跟手的那一段（px）。取转牌阈值：手指走到「松手就转」的那一刻之前，
 * 牌与手指一比一；过了这一刻牌已经「认定要转」，多出来的行程只用来表达阻力。
 * 阻尼段在接缝处的导数也是 1（见 dragOffset），所以变沉是平滑发生的，没有折点
 */
export const DRAG_FREE = SWIPE_DISTANCE;

/** 没过阈值松手时，橡皮筋回位的时长（ms）。CardDeck 写成 --snap-ms */
export const SNAP_MS = 360;

/** 手势锁住的轴：还没锁 / 横滑（归卡组） / 纵滑（归浏览器滚动） */
export type Axis = 'none' | 'x' | 'y';

/**
 * 锁轴：位移还在死区里就不锁（返回 'none'，调用方下一帧再问）；
 * 出了死区按两轴谁大锁谁，相等按纵向算（手指斜着划更可能是在滚页面）。
 * 坏值（NaN / ±Infinity）一律不锁，不拿它去判方向
 */
export function lockAxis(dx: number, dy: number): Axis {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 'none';
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DEAD_ZONE) return 'none';
  return Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
}

/**
 * 手指横向走了 dx、卡宽 cardWidth 时，牌该挪多少（px，带符号）。
 *
 * 分两段：
 * - |dx| ≤ DRAG_FREE：原样跟手（1:1）
 * - 再往外：`free + span · over / (span + over)`，span = 上限 − free、over = 超出的那段。
 *   over → 0 时导数为 1（接着 1:1 平顺过渡，没有折点）；over → ∞ 时趋近上限，
 *   所以拖到屏幕外也只是越来越沉，不会越过 DRAG_LIMIT_FRAC × 卡宽
 *
 * 量不到卡宽（未布局 / 坏值）时不设渐近段，只保 1:1 那一段就封顶：
 * 宁可少跟一点，也不在不知道卡多宽的时候把牌拖出容器。
 */
export function dragOffset(dx: number, cardWidth: number): number {
  if (!Number.isFinite(dx) || dx === 0) return 0;
  const sign = dx < 0 ? -1 : 1;
  const distance = Math.abs(dx);
  const limit =
    Number.isFinite(cardWidth) && cardWidth > 0 ? cardWidth * DRAG_LIMIT_FRAC : DRAG_FREE;
  // 卡窄到连 1:1 那一段都放不下时（极端窄屏）：上限说话，1:1 段让步
  const free = Math.min(DRAG_FREE, limit);
  if (distance <= free) return sign * distance;
  const span = limit - free;
  if (span <= 0) return sign * free;
  const over = distance - free;
  return sign * (free + (span * over) / (span + over));
}

/**
 * 松手该不该转牌：滑够 SWIPE_DISTANCE 一律转；没滑够但甩得比 SWIPE_VELOCITY 快也转
 * （快甩一小段就换牌是触屏的惯例）。死区之内不论多快都不转——那是一次点击。
 * elapsedMs 至少按 1ms 算（同一毫秒内的两个事件戳不能让速度变成 ∞；坏值同论）
 */
export function shouldTurn(dx: number, elapsedMs: number): boolean {
  if (!Number.isFinite(dx)) return false;
  const distance = Math.abs(dx);
  if (distance >= SWIPE_DISTANCE) return true;
  if (distance <= SWIPE_DEAD_ZONE) return false;
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(1, elapsedMs) : 1;
  return distance / elapsed > SWIPE_VELOCITY;
}
