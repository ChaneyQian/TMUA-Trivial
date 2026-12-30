import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as gestures from '../src/components/badge/gesture.ts';
import { badgeStops, nextFocus, onBadgeKey } from '../src/components/badge/focusTrap.ts';
import { cascade, evalLength, stripComments } from './helpers/css-rules.mjs';
import { code, jsxByClass, jsxChildren } from './helpers/source.mjs';

const source = fs.readFileSync('src/components/badge/IdBadge.tsx', 'utf8');
const css = stripComments(fs.readFileSync('src/components/badge/IdBadge.module.css', 'utf8'));
const { lockGestureAxis, flipProgress, shouldCommitFlip, lanyardPull, shouldStowPull, isLongPress } = gestures;

test('axis lock rejects jitter and diagonals and works in both directions', () => {
  for (const sign of [-1, 1]) {
    assert.equal(lockGestureAxis(9 * sign, 11), 'none');
    assert.equal(lockGestureAxis(10 * sign, 8), 'flip');
    assert.equal(lockGestureAxis(10 * sign, 9), 'none');
    assert.equal(lockGestureAxis(9, 12 * sign), 'pull');
    assert.equal(lockGestureAxis(10, 12 * sign), 'none');
    assert.equal(lockGestureAxis(23, 20 * sign), 'flip');
    assert.equal(lockGestureAxis(20, 25 * sign), 'pull');
  }
});

test('one page of travel flips the card, with directional flicks and inclusive thresholds', () => {
  const offsets = [-200, -50, 0, 50, 200];
  assert.deepEqual(offsets.map(x => flipProgress(x, false, 100)), [1, 0.5, 0, 0, 0]);
  assert.deepEqual(offsets.map(x => flipProgress(x, true, 100)), [1, 1, 1, 0.5, 0]);
  assert.equal(shouldCommitFlip(0.34, 0, false), true);
  assert.equal(shouldCommitFlip(0.33, -0.349, false), false);
  assert.equal(shouldCommitFlip(0.1, -0.35, false), true);
  assert.equal(shouldCommitFlip(0.66, 0, true), true);
  assert.equal(shouldCommitFlip(0.67, 0.349, true), false);
  assert.equal(shouldCommitFlip(0.9, 0.35, true), true);
});

test('pull stretches asymmetrically, stow and long-press have exact boundaries', () => {
  assert.equal(lanyardPull(0), 0);
  assert.equal(lanyardPull(-50), -36);
  assert.equal(lanyardPull(-300), -140);
  assert.ok(lanyardPull(50) > 0 && lanyardPull(100) > lanyardPull(50));
  assert.ok(lanyardPull(100) < 2 * lanyardPull(50) && lanyardPull(1000) <= 26);
  assert.ok(shouldStowPull(-68, 0));
  assert.ok(shouldStowPull(-15, -0.45));
  assert.ok(!shouldStowPull(-67, -0.449));
  assert.ok(!isLongPress(419) && isLongPress(420));
});

test('extras follow the card only after dropping, modified navigation passes through', () => {
  const card = {}, extra = {}, stow = {};
  const extras = [null, extra, undefined];
  assert.deepEqual(badgeStops('dropping', card, stow, extras), [card]);
  const stops = badgeStops('resting', card, stow, extras);
  assert.deepEqual(stops, [card, ...extras, stow]);
  assert.equal(nextFocus({ key: 'Tab' }, stops, card), extra);
  assert.equal(nextFocus({ key: 'Tab', shiftKey: true }, stops, stow), extra);
  const seen = [];
  const nav = { onLeft: () => seen.push('left'), onRight: () => seen.push('right') };
  for (const key of ['ArrowLeft', 'ArrowRight', 'Escape']) {
    const press = mods => onBadgeKey({ key, preventDefault: () => seen.push('prevent'), ...mods },
      [], null, () => seen.push('dismiss'), nav);
    for (const mod of ['ctrlKey', 'altKey', 'metaKey']) assert.equal(press({ [mod]: true }), false);
    assert.ok(press());
  }
  assert.deepEqual(seen, ['prevent', 'left', 'prevent', 'right', 'dismiss']);
});

test('zoom centers one page within the viewport and preserves the native pixel limit', () => {
  const width = cascade(css, '.stageZoom')['--page-w'];
  for (const [vw, vh, expected] of [[375, 812, 300], [320, 568, 448 * 54 / 85.6], [1440, 900, 300]]) {
    const terms = width.slice(4, -1).replace('100vw', vw).replace('100vh', vh).split(',');
    assert.ok(width.startsWith('min('));
    const page = Math.min(...terms.map(term => evalLength(term)));
    assert.equal(page, expected);
    assert.ok(page <= 300 && page <= vw - 32);
  }
  assert.equal(cascade(css, '.spreadZoomContact').transform, 'translateX(25%)');
  assert.equal(cascade(css, '.spreadZoomTip').transform, 'translateX(-25%)');
  for (const selector of ['.spreadZoomContact > .rightPage', '.spreadZoomTip .faceInner']) {
    assert.equal(cascade(css, selector).visibility, 'hidden');
    assert.equal(cascade(css, selector)['pointer-events'], 'none');
  }
});

test('paper creases are decorative siblings and the mini pass stays still at rest', () => {
  const src = code(source);
  for (const [page, spine] of [['rightPage', 'spineRight'], ['faceInner', 'spineLeft']]) {
    const inside = jsxChildren(src, jsxByClass(src, page)[0]);
    const back = jsxChildren(inside, jsxByClass(inside, 'back')[0]);
    const crease = jsxByClass(back, spine)[0];
    assert.equal(crease.attrs.get('aria-hidden'), '"true"');
    assert.ok(crease.selfClosing && crease.end < jsxByClass(back, 'backBody')[0].start);
    const rule = cascade(css, '.' + spine);
    assert.equal(rule['pointer-events'], 'none');
    assert.match(rule.background, /linear-gradient/);
    assert.equal(evalLength(rule.width, { '--u': 1 }), 16);
  }
  assert.equal(cascade(css, '.stageOpen .lanyard').translate, '0 calc(var(--u) * -26)');
  assert.match(cascade(css, ".stage[data-gesture='flip'] .lanyard").translate, /--flip-p/);
  assert.equal(cascade(css, '.ribbon:hover').transform, 'translateY(-1px)');
  assert.doesNotMatch(css, /ribbonSway|\binfinite\b/);
  assert.doesNotMatch(css, /:active\b/);
  assert.doesNotMatch(css, /animation-duration/);
  for (const part of ['.nickname', '.region']) assert.equal(cascade(css, part)['user-select'], 'text');
});

// Run the component's actual handlers with deterministic timers and pointer capture.
function handlers(overrides = {}) {
  const events = [], frames = new Map(), timers = [], listeners = {};
  const host = { children: [], dataset: {}, style: new Map() };
  host.style.setProperty = host.style.set;
  host.style.removeProperty = host.style.delete;
  const ref = (current = null) => ({ current });
  const window = {
    addEventListener: (key, fn) => { listeners[key] = fn; },
    removeEventListener: key => { delete listeners[key]; },
    getSelection: () => '',
  };
  const cleanups = [];
  listeners.unmount = () => cleanups.forEach(cleanup => cleanup());
  const env = {
    ...gestures, badgeStops, onBadgeKey, window, document: window,
    useRef: ref, useCallback: fn => fn,
    useEffect: fn => {
      const cleanup = fn();
      if (cleanup) cleanups.push(cleanup);
    },
    stage: 'resting', opened: true, focusPage: null, stowing: false,
    stageRef: ref(host), stowingRef: ref(false), dragRef: ref(), suppressClick: ref(false), pressStart: ref(),
    badgeRef: ref(), contactRef: ref(), tipRef: ref(), actionRef: ref(), switchRef: ref(), stowRef: ref(),
    ribbonRef: ref({ focus: opts => events.push(opts ?? 'focus') }), QUIET_FOCUS: 'quiet',
    foldUntil: ref(0), FOLD_MS: 640, FLY_MS: 700,
    setStage: s => events.push(s), setStowing: s => events.push(s),
    setFocusPage: s => events.push(s), setOpened: s => events.push(s),
    clearTimers: () => { timers.length = 0; }, after: (ms, fn) => timers.push({ ms, fn }),
    requestAnimationFrame: fn => frames.set(1, fn).size, cancelAnimationFrame: id => frames.delete(id),
    ...overrides,
  };
  const body = source.slice(source.indexOf('  const visible ='), source.lastIndexOf('useEffect(', source.indexOf('return holdOverlay()')));
  const js = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const run = new Function(...Object.keys(env), js + `
    return { cancelDrag, cancelPointer, stow, toggle, zoom, onPointerDownCapture, onClickCapture, onPointerDown, onPointerMove, onPointerUp };
  `);
  return { ...run(...Object.values(env)), events, frames, timers, host, listeners, env };
}

test('stow owns the fold timer through repeated dismissals and restores focus by source', () => {
  for (const source of ['keyboard', 'pointer']) {
    const h = handlers({ focusPage: 'tip' });
    h.stow(source);
    const fold = h.timers.shift();
    assert.equal(fold.ms, 640);
    h.stow();
    h.toggle();
    h.zoom('contact');
    assert.deepEqual(h.events, [true, null, false]);
    assert.equal(h.timers.length, 0);
    fold.fn();
    assert.equal(h.events.at(-1), 'flying');
    assert.equal(h.timers[0].ms, 700);
    h.timers.shift().fn();
    assert.deepEqual(h.events.slice(-3), ['stowed', false, source === 'pointer' ? 'quiet' : 'focus']);
  }
});

test('early opening clears drop, arrows switch zoom and Escape dismisses only zoom', () => {
  const h = handlers({ opened: false, stage: 'dropping' });
  h.timers.push('drop');
  const key = key => ({ key, preventDefault() {} });
  h.listeners.keydown(key('ArrowLeft'));
  assert.deepEqual(h.events, ['resting', null, true]);
  assert.equal(h.timers.length, 0);
  const z = handlers({ focusPage: 'tip' });
  for (const k of ['ArrowLeft', 'ArrowRight', 'Escape']) z.listeners.keydown(key(k));
  assert.deepEqual(z.events, ['contact', 'tip', null]);
  assert.equal(z.timers.length, 0);
});

test('drag coalesces frames, clears on interruption and suppresses trailing clicks', () => {
  const target = { closest: () => null, setPointerCapture() {}, hasPointerCapture: () => false };
  const pointer = (clientX, timeStamp) => ({
    pointerId: 1, isPrimary: true, button: 0, target, currentTarget: { ...target, offsetWidth: 400 },
    clientX, clientY: 0, timeStamp,
  });
  for (const end of ['blur', 'visibilitychange', 'up']) {
    const h = handlers({ opened: false });
    h.onPointerDown(pointer(100, 0));
    h.onPointerMove(pointer(80, 20));
    h.onPointerMove(pointer(20, 60));
    assert.equal(h.frames.size, 1);
    h.frames.get(1)();
    h.frames.clear();
    assert.equal(h.host.dataset.gesture, 'flip');
    assert.equal(h.host.style.get('--flip-p'), '0.4');
    h.onPointerMove(pointer(10, 70));
    if (end === 'up') h.onPointerUp(pointer(10, 80));
    else h.listeners[end]();
    assert.deepEqual(h.events, end === 'up' ? [null, true] : []);
    assert.equal(h.host.style.size + h.frames.size, 0);
    assert.deepEqual(h.host.dataset, {});
    assert.equal(h.env.suppressClick.current, true);
  }
  const h = handlers();
  h.onPointerDown(pointer(0, 0));
  h.onPointerUp(pointer(0, 420));
  assert.ok(h.env.suppressClick.current);
  const zoomed = handlers({ focusPage: 'contact' });
  zoomed.onPointerDown(pointer(100, 0));
  zoomed.onPointerMove(pointer(35, 65));
  zoomed.onPointerUp(pointer(30, 80));
  assert.deepEqual(zoomed.events, ['tip']);
  assert.equal(zoomed.frames.size, 0);

  const pull = handlers({ focusPage: 'tip' });
  pull.onPointerDown(pointer(100, 0));
  pull.onPointerMove({ ...pointer(100, 55), clientY: -50 });
  pull.frames.get(1)();
  assert.equal(pull.host.style.get('--pull-y'), '-36px');
  pull.onPointerUp({ ...pointer(100, 80), clientY: -70 });
  assert.equal(pull.host.style.size, 0);
  assert.deepEqual(pull.events, [true, null, false]);
  assert.equal(pull.timers[0].ms, 640);
});

test('click capture protects selected text, long presses and cancelled drags without swallowing keyboard activation', () => {
  const overlay = jsxByClass(code(source), 'overlay')[0];
  assert.equal(overlay.attrs.get('onClickCapture'), '{onClickCapture}');
  assert.equal(overlay.attrs.get('onPointerDownCapture'), '{onPointerDownCapture}');
  const h = handlers();
  const down = () => h.onPointerDownCapture({ button: 0, isPrimary: true, timeStamp: 100 });
  const blocked = (duration, detail = 1, area = 'spread') => {
    const target = { closest: selector => selector === '[data-spread]' && area === 'spread' };
    let stopped = false;
    h.onClickCapture({ target, detail, timeStamp: 100 + duration, stopPropagation() { stopped = true; } });
    return stopped;
  };
  down();
  assert.equal(blocked(419), false);
  down();
  assert.equal(blocked(420), true);
  down();
  h.env.window.getSelection = () => ' Hangzhou ';
  assert.equal(blocked(10), true);
  for (const area of ['stowBtn', 'actionBtn', 'backdrop']) {
    for (const duration of [10, 500]) {
      down();
      assert.equal(blocked(duration, 1, area), false, area);
    }
  }
  h.env.window.getSelection = () => '  ';
  h.onPointerDownCapture({ isPrimary: false });
  assert.equal(blocked(10), true);
  assert.equal(blocked(10, 0), false);
  down();
  assert.equal(blocked(10), false);
});

test('a second pointer cancels the peel and retract waits for the remaining fold', () => {
  let now = 100;
  const h = handlers({ opened: false, performance: { now: () => now } });
  let captured = false;
  const target = {
    closest: () => null, setPointerCapture() { captured = true; },
    hasPointerCapture: () => captured, releasePointerCapture() { captured = false; },
  };
  const start = { target, pointerId: 1, button: 0, isPrimary: true, currentTarget: { ...target, offsetWidth: 400 },
    clientX: 200, clientY: 0, timeStamp: 0 };
  h.onPointerDown({ ...start, button: 2 });
  assert.equal(captured, false);
  h.onPointerDown(start);
  assert.equal(captured, false);
  h.onPointerMove({ ...start, clientX: 90, timeStamp: 100 });
  h.frames.get(1)();
  assert.equal(h.host.dataset.gesture, 'flip');
  assert.equal(captured, true);
  const second = { ...start, isPrimary: false, pointerId: 2 };
  h.onPointerDownCapture(second);
  h.onPointerDown(second);
  assert.equal(captured, false);
  assert.equal(h.env.dragRef.current, null);
  assert.deepEqual(h.host.dataset, {});
  assert.equal(h.host.style.size, 0);
  now += 120;
  h.stow();
  assert.equal(h.timers[0].ms, 520);
});

test('zoom transfers focus before hiding a QR control or removing the switch', () => {
  const h = handlers();
  const action = { focus() { h.env.document.activeElement = action; } };
  h.env.actionRef.current = action;
  h.env.document.activeElement = { closest: selector => selector === '[data-code]' };
  h.zoom('tip');
  assert.equal(h.env.document.activeElement, action);
  h.env.document.activeElement = h.env.switchRef.current = {};
  h.zoom(null);
  assert.equal(h.env.document.activeElement, action);
});

test('stow moves focus before hiding controls, and toggle and zoom respect input modality', () => {
  for (const mode of ['pointer', 'keyboard']) {
    const options = mode === 'pointer' ? { focusVisible: false, preventScroll: true } : { preventScroll: true };
    for (const control of ['code', 'actionRef', 'switchRef']) {
      const h = handlers({ QUIET_FOCUS: { focusVisible: false } });
      const active = { closest: sel => control === 'code' && sel === '[data-code]' };
      h.env.document.activeElement = active;
      if (control !== 'code') h.env[control].current = active;
      h.env.badgeRef.current = { focus: opts => h.events.push(opts) };
      h.stow(mode);
      assert.deepEqual(h.events, [true, options, null, false]);
    }
    const h = handlers({ QUIET_FOCUS: { focusVisible: false } });
    h.env.document.activeElement = { closest: () => true };
    h.env.actionRef.current = h.env.badgeRef.current = { focus: opts => h.events.push(opts) };
    h.zoom('tip', mode);
    h.toggle(mode);
    assert.deepEqual(h.events, [options, 'tip', options, null, false]);
  }
});

test('exit zoom skips one repaint and clears the exception on interruption', () => {
  for (const part of ['spread', 'leaf']) {
    assert.equal(cascade(css, '.stage[data-zoom-settling] .' + part).transition, 'none');
    assert.match(cascade(css, '.' + part).transition, /transform 640ms/);
  }
  for (const end of ['paint', 'toggle', 'stow', 'zoom', 'unmount']) {
    const h = handlers({ focusPage: 'contact' });
    const paint = () => {
      const frame = h.frames.get(1);
      h.frames.clear();
      frame();
    };
    h.zoom(null, 'keyboard');
    assert.equal(h.host.dataset.zoomSettling, '');
    paint();
    assert.equal(h.host.dataset.zoomSettling, '');
    if (end === 'paint') paint();
    else if (end === 'unmount') h.listeners.unmount();
    else if (end === 'zoom') h.zoom('tip', 'pointer');
    else h[end]('keyboard');
    assert.equal(h.host.dataset.zoomSettling, undefined);
    assert.equal(h.frames.size, 0);
  }
});

test('diagonal travel including the release point suppresses taps even after returning to origin', () => {
  for (const [move, up, suppressed] of [[60, 0, true], [0, 60, true], [5, 5, false]]) {
    const h = handlers();
    const point = n => ({ pointerId: 3, isPrimary: true, button: 0, target: { closest: () => null },
      currentTarget: { offsetWidth: 400 }, clientX: n, clientY: n, timeStamp: n });
    h.onPointerDown(point(0));
    h.onPointerMove(point(move));
    h.onPointerUp({ ...point(up), timeStamp: 100 });
    assert.equal(h.env.suppressClick.current, suppressed);
    assert.deepEqual(h.events, []);
  }
});

test('native menus and outside releases clear pending presses, cancellation follows the captured pointer', () => {
  const attrs = jsxByClass(code(source), 'spread')[0].attrs;
  assert.ok(attrs.has('data-spread'));
  assert.equal(attrs.get('onContextMenu'), '{cancelDrag}');
  assert.equal(attrs.get('onPointerCancel'), '{cancelPointer}');
  const lost = new Function('cancelPointer', 'return ' + attrs.get('onLostPointerCapture').slice(1, -1));
  for (const end of ['pointerup', 'pointercancel', 'contextmenu', 'lost']) {
    const h = handlers();
    let captures = 0;
    const spread = { offsetWidth: 400, setPointerCapture() { captures++; } };
    const start = { pointerId: 4, isPrimary: true, button: 0, target: { closest: () => null },
      currentTarget: spread, clientX: 0, clientY: 0, timeStamp: 0 };
    h.onPointerDown(start);
    h.listeners.pointercancel({ pointerId: 5 });
    assert.ok(h.env.dragRef.current);
    assert.equal(captures, 0);
    if (end === 'lost') {
      const release = lost(h.cancelPointer);
      h.onPointerMove({ ...start, clientX: 30, timeStamp: 20 });
      h.onPointerMove({ ...start, clientX: 40, timeStamp: 30 });
      assert.equal(captures, 1);
      release(start);
      release({ ...start, target: spread, pointerId: 5 });
      assert.ok(h.env.dragRef.current);
      release({ ...start, target: spread });
    } else if (end === 'contextmenu') h.cancelDrag({ preventDefault: assert.fail });
    else h.listeners[end](start);
    assert.equal(h.env.dragRef.current, null);
    assert.equal(h.frames.size, 0);
  }
});

test('show resets zoom and companion status uses an available bold weight', () => {
  const show = source.slice(source.indexOf('const show ='), source.indexOf('const visible ='));
  assert.match(show, /setFocusPage\(null\)[^]*setStage\('dropping'\)/);
  const companion = fs.readFileSync('src/components/companion/PixelCompanion.module.css', 'utf8');
  assert.match(cascade(companion, '.statusBubble').font, /^700 /);
});
