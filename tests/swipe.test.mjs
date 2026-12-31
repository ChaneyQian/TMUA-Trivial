import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// 手机上大厅卡组的跟手拖动手感（P12，Design §17-B 第 6 条 / §29）：
// 非线性阻尼、没过阈值松手的橡皮筋回弹、过阈值接着滑、侧牌视差、触屏按压态。
import {
  DRAG_FREE,
  DRAG_LIMIT_FRAC,
  SNAP_MS,
  SWIPE_DEAD_ZONE,
  SWIPE_DISTANCE,
  SWIPE_VELOCITY,
  dragOffset,
  lockAxis,
  shouldTurn,
} from '../src/components/deck/swipe.ts';
import { TURN_MS } from '../src/components/deck/turnGuard.ts';
import {
  cascade,
  declarations,
  parseRules,
  parseTransition,
  stripComments,
  subject,
  timeMs,
} from './helpers/css-rules.mjs';
import { attrValue, calls, code, effects, fnBody, jsxOpening, namedFn, namedImports } from './helpers/source.mjs';

const deckPath = 'src/components/deck/CardDeck.tsx';
const cssPath = 'src/components/deck/Deck.module.css';
const deckSrc = fs.readFileSync(deckPath, 'utf8');
const deck = code(deckSrc);
const css = stripComments(fs.readFileSync(cssPath, 'utf8'));

/** 各档窄屏下的卡宽（--card-w = min(340, (100vw − 2rem) / 1.32)） */
const cardWidthAt = (viewport) => Math.min(340, (viewport - 32) / 1.32);

/** 函数体里出现 needle 的那个具名函数：[名字, 函数体]。按行为找，不按名字找——改名不该让断言红 */
function fnWith(needle) {
  for (const m of deck.matchAll(/const (\w+) = \(/g)) {
    const fn = namedFn(deck, m[1]);
    if (fn && fnBody(fn).includes(needle)) return [m[1], fnBody(fn)];
  }
  return assert.fail(`找不到含「${needle}」的函数`);
}

/** cubic-bezier 的缓动曲线在 t 处的进度（y）。t 是贝塞尔参数，不是时间——判过冲只看 y 的取值范围 */
function bezierY(y1, y2, t) {
  const u = 1 - t;
  return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
}

/** 按顶层逗号切开（括号里的逗号不切）：'a, cubic-bezier(0, 1, 0, 1), c' → 三项 */
function commaList(value) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of String(value ?? '')) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** 'cubic-bezier(0.34, 1.56, 0.64, 1)' → { peak: 最大进度, crossings: 越过终点的次数 } */
function easingShape(value) {
  // 关键字缓动（ease / linear / ease-out…）的进度一律在 0–1 之间，不过冲
  if (!/\d/.test(value)) return { peak: 1, crossings: 0 };
  const nums = (value.match(/-?\d*\.?\d+/g) || []).map(Number);
  assert.equal(nums.length, 4, `认不出的缓动：${value}`);
  const [, y1, , y2] = nums;
  let peak = 0;
  let crossings = 0;
  let above = false;
  for (let i = 0; i <= 2000; i++) {
    const y = bezierY(y1, y2, i / 2000);
    peak = Math.max(peak, y);
    // 「越过终点」= 进度超过 1；一上一下各算一次，所以单次过冲是 2
    const now = y > 1 + 1e-9;
    if (now !== above) crossings++;
    above = now;
  }
  return { peak, crossings };
}

test('the drag follows the finger one to one up to the commit threshold, then gets heavier and never passes its cap', () => {
  // 上限是渐近的：卡宽的 40%，怎么拽都只是逼近，不存在一个硬停点
  assert.equal(DRAG_LIMIT_FRAC, 0.4);
  // 1:1 那一段就是转牌阈值：手指走到「松手就转」之前，牌与手指严丝合缝
  assert.equal(DRAG_FREE, SWIPE_DISTANCE);

  for (const viewport of [320, 375, 414, 768]) {
    const cardW = cardWidthAt(viewport);
    const cap = cardW * DRAG_LIMIT_FRAC;

    // 小位移 1:1（含阈值那一点）
    for (const dx of [0.5, 1, 5, 8, 20, 39, 40]) {
      assert.equal(dragOffset(dx, cardW), dx, `${viewport} 宽、拖 ${dx}px 该原样跟手`);
      assert.equal(dragOffset(-dx, cardW), -dx, '左右对称');
    }

    // 过了阈值越拖越沉：永远小于 1:1、永远小于上限，且单调递增
    let last = 40;
    for (const dx of [41, 60, 100, 160, 240, 400, 1000, 1e6]) {
      const got = dragOffset(dx, cardW);
      assert.ok(got < dx, `拖 ${dx}px 却跟了 ${got}px，没有变沉`);
      assert.ok(got < cap, `拖 ${dx}px 越过了上限 ${cap.toFixed(1)}px`);
      assert.ok(got > last, `拖 ${dx}px 比 ${last.toFixed(1)}px 还少，位移不单调`);
      assert.equal(dragOffset(-dx, cardW), -got, '左右对称');
      last = got;
    }
    // 拽到天边也只是逼近上限
    assert.ok(cap - dragOffset(1e9, cardW) < 0.001);

    // 接缝处是平滑的：阈值两侧的斜率都接近 1，没有「突然一顿」的折点
    const slope = (at, h = 0.01) => (dragOffset(at + h, cardW) - dragOffset(at - h, cardW)) / (2 * h);
    assert.ok(Math.abs(slope(DRAG_FREE) - 1) < 0.02, `接缝处斜率 ${slope(DRAG_FREE).toFixed(3)}，不平滑`);
    // 再往外确实在变沉（斜率越来越小）
    assert.ok(slope(80) < slope(50) && slope(50) < slope(41));
    assert.ok(slope(200) < 0.5);

    // 几何：上限留得下「让开两倍露边」的余地，又不让前牌走掉半张
    assert.ok(cap >= 2 * SWIPE_DISTANCE, `${viewport} 宽时上限 ${cap.toFixed(1)}px 还不到阈值的两倍`);
    assert.ok(cap <= cardW / 2, `${viewport} 宽时上限 ${cap.toFixed(1)}px 超过了半张牌`);
  }

  // 量不到卡宽（未布局 / 坏值）：只保 1:1 那一段就封顶，宁可少跟一点也不把牌拖出容器
  for (const bad of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, undefined]) {
    assert.equal(dragOffset(500, bad), DRAG_FREE, `卡宽 ${bad} 时该封在 ${DRAG_FREE}px`);
    assert.equal(dragOffset(-500, bad), -DRAG_FREE);
    assert.equal(dragOffset(12, bad), 12, '1:1 那一段照常');
  }
  // 卡窄到连 1:1 那一段都放不下：上限说话
  assert.equal(dragOffset(500, 50), 50 * DRAG_LIMIT_FRAC);
  assert.ok(dragOffset(5, 50) <= 5);

  // 坏位移不写进样式
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(dragOffset(bad, 260), 0);
  }
  assert.equal(dragOffset(0, 260), 0);
  assert.equal(Object.is(dragOffset(-0, 260), -0), false, '负零也规整成 0');
});

test('the axis locks only outside the dead zone, and a slanted swipe counts as scrolling', () => {
  assert.equal(SWIPE_DEAD_ZONE, 8);
  // 死区内不锁：这一下还可能是点击
  for (const [dx, dy] of [[0, 0], [7, 0], [0, -7], [5, 5], [-7.9, 7.9]]) {
    assert.equal(lockAxis(dx, dy), 'none', `(${dx}, ${dy}) 不该锁轴`);
  }
  // 出了死区按谁大锁谁
  assert.equal(lockAxis(9, 0), 'x');
  assert.equal(lockAxis(-9, 3), 'x');
  assert.equal(lockAxis(0, 9), 'y');
  assert.equal(lockAxis(3, -9), 'y');
  // 恰好 45°：按纵向算，页面照常滚
  assert.equal(lockAxis(9, 9), 'y');
  assert.equal(lockAxis(-9, -9), 'y');
  // 坏值不拿去判方向
  for (const [dx, dy] of [[Number.NaN, 20], [20, Number.NaN], [Number.POSITIVE_INFINITY, 0]]) {
    assert.equal(lockAxis(dx, dy), 'none');
  }
});

test('a release turns the card when it went far enough or was flung fast enough, and never from a tap', () => {
  assert.equal(SWIPE_DISTANCE, 40);
  assert.equal(SWIPE_VELOCITY, 0.35);

  // 滑够了：不论多慢
  assert.equal(shouldTurn(40, 5000), true);
  assert.equal(shouldTurn(-40, 5000), true);
  assert.equal(shouldTurn(39, 5000), false);
  // 没滑够但甩得快
  assert.equal(shouldTurn(20, 50), true, '0.4px/ms 是一次快甩');
  assert.equal(shouldTurn(20, 58), false, '0.345px/ms 不够快');
  assert.equal(shouldTurn(-20, 50), true);
  // 死区之内不论多快都不转：那是一次点击
  assert.equal(shouldTurn(8, 1), false);
  assert.equal(shouldTurn(-8, 1), false);
  assert.equal(shouldTurn(8.5, 1), true);
  // 同一毫秒内的两个事件戳不能把速度算成无穷
  assert.equal(shouldTurn(9, 0), true);
  assert.equal(shouldTurn(9, -5), true);
  assert.equal(shouldTurn(9, Number.NaN), true);
  assert.equal(shouldTurn(Number.NaN, 10), false);
  assert.equal(shouldTurn(0, 10), false);
});

test('a release that did not commit springs back past zero exactly once, and only for that release', () => {
  // 时长：回弹比转牌（350ms）另算一条，不借用它的常量
  assert.ok(SNAP_MS >= 200 && SNAP_MS <= 500, `回弹 ${SNAP_MS}ms 不在合理区间`);
  assert.notEqual(SNAP_MS, TURN_MS, '回弹与转牌是两件事，时长不许混成一个');

  // 组件把 SNAP_MS 写成 --snap-ms（同 TURN_MS → --turn-ms 的体例），样式表读它
  const root = jsxOpening(deck, 'styles.deck}');
  const style = attrValue(root.attrs.get('style')) ?? '';
  assert.match(style, /['"]--snap-ms['"]: `\$\{SNAP_MS\}ms`/, '--snap-ms 要由 SNAP_MS 写出');
  assert.ok(namedImports(deckSrc, './swipe').has('SNAP_MS'));

  // 回弹只改时长与缓动，过渡的属性清单仍在 .card 那一处（transform / opacity / z-index）
  const snap = cascade(css, '.releasing .card');
  assert.equal(snap.transition, undefined, '别重写 transition 简写，属性清单只有一个出处');

  // 两条都得逐项对着 .card 那张清单：单值会按属性数循环套到每一项上，
  // 层级那一项就从「0s 延到中点的硬切」变成带过冲的补间（交叉审查 2026-11-19）
  const items = parseTransition(cascade(css, '.card').transition);
  assert.deepEqual(items.map((t) => t.property), ['transform', 'opacity', 'z-index']);
  const durations = commaList(snap['transition-duration']);
  const easings = commaList(snap['transition-timing-function']);
  assert.equal(durations.length, items.length, `回弹的时长只写了 ${durations.length} 项，清单有 ${items.length} 项`);
  assert.equal(easings.length, items.length, `回弹的缓动只写了 ${easings.length} 项，清单有 ${items.length} 项`);
  for (const [i, item] of items.entries()) {
    const flips = item.property === 'z-index';
    // 层级：回弹期间照旧 0s（它是转牌正中那一下硬切用的，补间它只会让谁压谁说不清）
    const want = flips ? 0 : SNAP_MS;
    assert.equal(timeMs(durations[i], { '--snap-ms': SNAP_MS }), want, `${item.property} 的回弹时长该是 ${want}ms`);
    if (flips) assert.ok(easingShape(easings[i]).peak <= 1 + 1e-9, `层级不该用过冲的缓动：${easings[i]}`);
    else assert.equal(easings[i], 'var(--snap-ease)', `${item.property} 该用回弹的缓动`);
  }

  // 缓动真的过冲，而且只过冲一次（曲线越过终点一次就单调落回）
  const ease = cascade(css, '.deck')['--snap-ease'];
  const shape = easingShape(ease);
  assert.ok(shape.peak > 1.03, `${ease} 的最大进度只有 ${shape.peak.toFixed(3)}，看不出回弹`);
  assert.ok(shape.peak < 1.2, `${ease} 过冲 ${((shape.peak - 1) * 100).toFixed(1)}%，太夸张`);
  assert.equal(shape.crossings, 2, `${ease} 在终点上下穿了 ${shape.crossings} 次，不是「只回弹一次」`);

  // 光效关：换成转牌同款的普通缓动，不过冲（位移本身照旧跟手——lib/fx 不管直接操作的反馈）
  const offEase = cascade(css, ":global(:root[data-fx='off']) .deck")['--snap-ease'];
  assert.ok(offEase, '光效关时要给一条不过冲的缓动');
  assert.ok(easingShape(offEase).peak <= 1 + 1e-9, `光效关时还在过冲：${offEase}`);
  assert.equal(easingShape(offEase).crossings, 0);
  // 那条规则只管这一个变量，不顺手改别的
  const offDeck = parseRules(css).filter((rule) =>
    rule.selector.split(',').some((one) => one.trim() === ":global(:root[data-fx='off']) .deck"),
  );
  assert.equal(offDeck.length, 1);
  assert.deepEqual(Object.fromEntries(declarations(offDeck[0].body)), { '--snap-ease': offEase });

  // 减动效：直接复位，一点不过冲（降级块里单列了 .releasing .card——裸 .card 压不住它）
  const reduced = parseRules(css).filter((rule) => rule.inReduced);
  const beaten = (selector) =>
    reduced.some(
      (rule) =>
        rule.selector.split(',').some((one) => one.trim() === selector) &&
        declarations(rule.body).some(([prop, value]) => prop === 'transition' && value === 'none'),
    );
  assert.ok(beaten('.releasing .card'), '减动效下回弹没被关掉');

  // 跟手本身不降级：手指走到哪牌就在哪，减动效与光效关都照跟（这是直接操作，不是动效）
  assert.equal(cascade(css, '.dragging .card').transition, 'none');
  for (const rule of parseRules(css)) {
    for (const one of rule.selector.split(',')) {
      if (subject(one) !== 'card') continue;
      if (!/\.dragging\b/.test(one)) continue;
      for (const [prop, value] of declarations(rule.body)) {
        assert.ok(prop === 'transition' && value === 'none', `${one.trim()} 给跟手期间加了 ${prop}: ${value}`);
      }
    }
  }
});

test('committing a turn carries on from where the finger let go: the drag is cleared in the same tick as the slot swap', () => {
  const end = fnBody(namedFn(deck, 'onTouchEnd'));

  // 收手复位的那个函数：它才是清 --drag 与那几个类名的唯一出处
  const [clear, clearBody] = fnWith("removeProperty('--drag')");
  assert.match(clearBody, /classList\.add\(styles\.releasing\)/, '回弹靠挂类名');
  // 回弹类名只在这一次松手期间挂着：补间走完由定时器摘掉（时长读 SNAP_MS，不另写一个数）
  const [timer] = calls(clearBody, 'window.setTimeout');
  assert.ok(timer, '回弹类名要有撤除的定时器');
  assert.match(timer.args, /SNAP_MS/, '定时器的时长要读 SNAP_MS');
  assert.match(timer.args, /classList\.remove\(styles\.releasing\)/);

  // 没过阈值：直接清位移并按是否真横滑过决定是否挂回弹，绝不调 onFront；
  // 过阈值：保留已绘位移直到新 front 提交前的 useLayoutEffect 原子清掉（并挂有界兜底防外层拒切），
  // 随后同步调 onFront，避免慢帧下旧槽位先弹回 0 闪一帧再跳新槽位
  const notTurnIf = end.indexOf('if (!turn) {');
  assert.ok(notTurnIf >= 0, 'onTouchEnd 要明确区分没过阈值与过阈值两支');
  const notTurnEnd = end.indexOf('return;', notTurnIf);
  const notTurnBranch = end.slice(notTurnIf, notTurnEnd);
  const [clearCall] = calls(notTurnBranch, clear);
  assert.ok(clearCall, '没过阈值的一支要走收手复位');
  assert.match(clearCall.args, /axis === 'x'/, '只有真横滑过的那次松手才回弹');
  const turnBranch = end.slice(notTurnEnd);
  assert.equal(calls(turnBranch, clear).length, 0, '过阈值松手时不得在 React 提交前提前清 --drag');
  const turnAt = turnBranch.indexOf('onFront(stepZone(front,');
  assert.ok(turnAt > 0, '过阈值要同步触发 onFront 转牌');
  assert.match(turnBranch.slice(turnAt), /^onFront\(stepZone\(front, \w+ < 0 \? 1 : -1\)\)/);
  // 过阈值分支内先武装有界交接兜底（且清掉挂起的 rAF，不强制补写未绘位移），再同步调 onFront
  const handoffFn = fnWith('handoffTimerRef.current = window.setTimeout');
  const [handoffCall] = calls(turnBranch, handoffFn[0]);
  assert.ok(handoffCall && handoffCall.at < turnAt, '过阈值要在 onFront 之前武装有界兜底并停掉挂起帧');
  assert.doesNotMatch(end, /requestAnimationFrame|setTimeout/);

  // 新 front 提交前同一拍（useLayoutEffect([front])）原子清掉交接中的 --drag / .dragging / 兜底计时器
  const frontLayout = effects(deck, 'useLayoutEffect').find((e) => e.deps?.length === 1 && e.deps[0] === 'front');
  assert.ok(frontLayout, '找不到提交前清理交接的 useLayoutEffect([front])');
  assert.ok(calls(frontLayout.body, clear).some((c) => c.args === ''), 'front 变更提交前要无回弹清掉 --drag');

  // 手势被系统收走（来电）：直接复位，不弹
  const cancel = fnBody(namedFn(deck, 'onTouchCancel'));
  const [cancelClear] = calls(cancel, clear);
  assert.ok(cancelClear && cancelClear.args === '', 'touchcancel 该直接复位（不传 snap）');

  // 第二根手指按下来（多指缩放）：这次手势不要了，位移也要复位、按压也要撤——
  // 只丢起点的话牌会冻在刚才的偏移上，直到下一次手势才回零
  const start = fnBody(namedFn(deck, 'onTouchStart'));
  const many = start.slice(0, start.indexOf('return;') + 'return;'.length);
  assert.match(many, /touches\.length !== 1/, 'onTouchStart 的第一支就该是多指');
  const [manyClear] = calls(many, clear);
  assert.ok(manyClear && manyClear.args === '', '多指那一支该直接复位（不传 snap）');
  const setterName = deck.match(/const (\w+) = \(on: boolean\) => \{[^;]*classList\.toggle\(styles\.pressing, on\)/)?.[1];
  assert.ok(setterName, '找不到按压态的开关');
  assert.match(many, new RegExp(`${setterName}\\(false\\)`), '多指那一支该撤掉按压态');

  // 若上一次外层拒切留着挂起交接，新落指须直接 clearDrag() 复位，不得只取消定时器导致牌面永久偏移；
  // 且转牌补间（TURN_MS）未走完时拒绝接管新横滑，避免 .dragging 的 transition: none 在半途硬切闪屏
  const afterMany = start.slice(many.length);
  assert.match(afterMany, new RegExp(`if \\(handoffTimerRef\\.current\\) ${clear}\\(\\);`), '挂起交接被新触摸打断时要完整清位');
  assert.match(afterMany, /if \(!settled\(\)\) \{\s*touchRef\.current = null;\s*return;\s*\}/, '转牌补间未结束时不接新横滑');

  // ResizeObserver 缺失时不写 cardWRef 缓存，确保横竖屏切换后仍按实测宽度走
  const resizeEff = effects(deck).find((e) => /ResizeObserver/.test(e.body));
  assert.ok(resizeEff, '找不到维护卡宽缓存的 ResizeObserver effect');
  assert.ok(
    resizeEff.body.indexOf("typeof ResizeObserver === 'undefined'") < resizeEff.body.indexOf('cardWRef.current ='),
    '缺少 ResizeObserver 时应提前返回而不缓存旧卡宽',
  );

  // 键盘转牌也走同一条复位，且不带回弹——键盘与点击的补间一点不受这批改动影响
  const [rotateClear] = calls(fnBody(namedFn(deck, 'rotate')), clear);
  assert.ok(rotateClear && rotateClear.args === '', '键盘 ←→ 转牌不该挂回弹');

  // 卸载时把悬着的定时器与挂起的 rAF 全部清掉（它们会去碰已经摘掉的节点）
  const teardown = effects(deck).find((e) => e.deps?.length === 0 && /clearTimeout/.test(e.body));
  assert.ok(teardown, '缺一个卸载时清定时器的 effect');
  assert.match(teardown.body, /cancelAnimationFrame/, '卸载时要一并取消挂起的跟手帧');
});

test('the drag is damped before it reaches the node, and still never costs a React render', () => {
  const move = fnBody(namedFn(deck, 'onTouchMove'));

  // 位移写进节点的那一步：rAF 合并写入，一帧最多写一次
  const [track, trackBody] = fnWith("setProperty('--drag'");
  assert.match(trackBody, /requestAnimationFrame\(/, '跟手写 --drag 要走 rAF 合并');
  assert.match(trackBody, /setProperty\('--drag', `\$\{\w+\}px`\)/);
  assert.match(trackBody, /classList\.add\(styles\.dragging\)/);

  // 交给它的是阻尼后的值，不是原始 dx
  const [write] = calls(move, track);
  assert.ok(write, 'touchmove 要把位移写进节点');
  assert.match(write.args, /^dragOffset\([^,]+, [^)]+\)$/, `写进节点的是 ${write.args}，没过阻尼`);
  assert.doesNotMatch(move, /\*/, 'touchmove 里不该再有线性打折的乘法');
  // 锁轴也走纯函数
  assert.ok(calls(move, 'lockAxis').length === 1);
  const fromSwipe = namedImports(deckSrc, './swipe');
  for (const name of ['dragOffset', 'lockAxis', 'shouldTurn']) assert.ok(fromSwipe.has(name), `${name} 要从 ./swipe 来`);

  // 卡宽在落指那一刻量一次，跟手期间不读布局（量布局就是逼一次同步样式计算）
  assert.match(fnBody(namedFn(deck, 'onTouchStart')), /offsetWidth/);
  assert.doesNotMatch(move, /offsetWidth|offsetHeight|getComputedStyle|ClientRect/);

  // 跟手一帧都不进 React：没有 state，也没有 preventDefault（React 的 touchmove 是 passive 挂载的）
  assert.doesNotMatch(deck, /useState|useReducer/);
  for (const handler of ['onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel']) {
    assert.doesNotMatch(fnBody(namedFn(deck, handler)), /preventDefault/, `${handler} 里不许 preventDefault`);
  }
  // 纵向滚动照旧交给浏览器
  assert.match(cascade(css, '.viewport')['touch-action'], /^pan-y\b/);
});

test('the layers behind the front card follow at a shallower rate, for free', () => {
  const vars = cascade(css, '.deck');
  const side = Number(vars['--drag-side']);
  const back = Number(vars['--drag-back']);
  assert.ok(side > 0 && side < 1, `侧牌的景深系数 ${vars['--drag-side']} 不在 (0, 1) 里`);
  assert.ok(back > 0 && back < side, `第三层要比侧牌跟得更少（现在 ${back} vs ${side}）`);
  // 不能太浅：差太多牌堆就散了
  assert.ok(side >= 0.6 && back >= 0.4);

  // 前牌 1:1（手指按着的就是它），侧牌与第三层各乘自己的系数
  assert.match(cascade(css, '.slotFront').transform, /translate3d\(var\(--drag, 0px\), 0, 0\)/);
  for (const [slot, factor] of [
    ['.slotRight', '--drag-side'],
    ['.slotLeft', '--drag-side'],
    ['.slotBack', '--drag-back'],
    ['.slotDeep', '--drag-back'],
  ]) {
    const transform = cascade(css, slot).transform ?? '';
    assert.match(
      transform,
      new RegExp(`calc\\(var\\(--drag, 0px\\) \\* var\\(${factor}\\)`),
      `${slot} 没按 ${factor} 跟手`,
    );
  }

  // 视差不花一次重渲染：全在 calc 里，组件只写一个 --drag
  assert.equal((deck.match(/setProperty\('--drag'/g) || []).length, 1);
  assert.doesNotMatch(deck, /--drag-side|--drag-back/);

  // 位移封顶之后，第三层也只从前牌背后露出有限的一截（0.4 × 0.6 = 0.24 卡宽），
  // 还在两张侧牌（z-index 1）之下，不会冒到最外圈
  const strip = DRAG_LIMIT_FRAC * (1 - back) - (1 - Number(vars['--slot-back-scale'])) / 2;
  assert.ok(strip > 0 && strip < 0.3, `第三层会露出 ${strip.toFixed(3)} 卡宽，太多了`);
  assert.ok(Number(cascade(css, '.slotBack')['z-index']) < Number(cascade(css, '.slotRight')['z-index']));
});

test('touch gets a press state of its own: front card only, never on a desktop mouse, never fighting the tilt', () => {
  // 只在没有悬停的设备上——鼠标那一侧的反馈是倾斜与高光（useCardTilt 只认精确指针）
  const press = cascade(css, '.pressing .slotFront > .tilt', { media: '(hover: none)' });
  assert.match(press.transform ?? '', /^scale\(0\.9\d+\)$/, `按压态是轻微下沉，现在是 ${press.transform}`);
  assert.equal(cascade(css, '.pressing .slotFront > .tilt').transform, undefined, '按压态不许漏到桌面');

  // 按压态的每一条规则都关在 (hover: none) 里，且只动 transform
  const pressRules = parseRules(css).filter((rule) => /\.pressing\b/.test(rule.selector));
  assert.ok(pressRules.length >= 1);
  for (const rule of pressRules) {
    assert.equal(rule.at, '@media (hover: none)', `${rule.selector} 没关在触屏那一档里`);
    for (const [prop] of declarations(rule.body)) {
      assert.ok(prop === 'transform', `按压态改了 ${prop}，只准动 transform`);
    }
  }

  // 触屏那一档把倾斜层的补间换成按压该有的短补间（按下与松开都一样快），桌面的 560ms 回弹一个字不动
  const touchTilt = cascade(css, '.viewport .tilt', { media: '(hover: none)' });
  const [item] = parseTransition(touchTilt.transition);
  assert.ok(item && item.property === 'transform', `触屏那档的倾斜层补间是 ${touchTilt.transition}`);
  assert.ok(timeMs(item.duration) <= 200, `按压的补间 ${item.duration} 太长，按下去不够利索`);
  assert.equal(cascade(css, '.tilt').transition, 'transform 560ms cubic-bezier(0.34, 1.56, 0.64, 1)');
  // 减动效：按压态仍在（手指按着就该有反应），只是瞬时切换
  const reduced = parseRules(css).filter((rule) => rule.inReduced);
  assert.ok(
    reduced.some(
      (rule) =>
        rule.selector.split(',').some((one) => one.trim() === '.viewport .tilt') &&
        declarations(rule.body).some(([p, v]) => p === 'transition' && v === 'none'),
    ),
    '减动效下按压的补间没被关掉',
  );

  // 接线：按压态挂在前牌的命中层上（快速开始按钮压在命中层之上，它的触摸不经过这里）
  const hit = jsxOpening(deck, 'className={styles.hit}');
  const handler = attrValue(hit.attrs.get('onTouchStart')) ?? '';
  assert.match(handler, /^isFront \? (\w+) : undefined$/, `命中层的 onTouchStart 是 ${handler}`);
  const pressFn = fnBody(namedFn(deck, handler.match(/^isFront \? (\w+) :/)[1]));
  // 刚转过牌的 TURN_MS 内不给反馈：那一下点击本来就不认（turnGuard），不说来源 = 按指针算
  const [guard] = calls(pressFn, 'settled');
  assert.ok(guard && guard.args === '', '按压态要过转牌守卫，且不给键盘开口子');
  assert.match(pressFn, /touches\.length !== 1/, '多指不算按压');

  // 按压态的开关只有一处（toggle 一个类名），且锁轴 / 松手 / 手势被收走时都撤掉
  const setterDecl = deck.match(/const (\w+) = \(on: boolean\) => \{[^;]*classList\.toggle\(styles\.pressing, on\)/);
  assert.ok(setterDecl, '找不到按压态的开关');
  const setter = setterDecl[1];
  assert.match(pressFn, new RegExp(`${setter}\\(true\\)`));
  for (const handler2 of ['onTouchMove', 'onTouchEnd', 'onTouchCancel']) {
    assert.match(fnBody(namedFn(deck, handler2)), new RegExp(`${setter}\\(false\\)`), `${handler2} 没撤按压态`);
  }
  // 转牌守卫的语义没动：命中层与快速开始各自那套判断仍在（细则见 deck.test）
  assert.equal(calls(deck, 'acceptsActivation').length, 1);
});
