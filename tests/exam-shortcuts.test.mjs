import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// 答题页快捷键速查卡（P12，Design §30）：按 ? 弹出的那张卡，与顶栏副栏上那颗安静的小钮。
// 这一组盯五件事：
//   1. 防漂移（双向）：清单（lib/shortcuts.ts）里声明的每个按键，ExamApp 的 onKey 真的管；
//      onKey 管的按键，清单里也不许漏。按行为判——把 onKey 原样取出、换上替身真按一遍，
//      不比字面（照 tests/exam-keys 的办法）。
//   2. 开着时答题快捷键全部失效：按 A 不选项、Enter 不批改、←→ 不切题，只认 Esc 与再按一次 ?。
//   3. 弹层：role=dialog + aria-modal + 标题、Tab 焦点陷阱、关掉后焦点归还、点遮罩关。
//   4. 安静：一次 120ms 的 opacity 淡入，减动效 / 光效关时直接出现；没有阴影、滤镜、循环。
//   5. 范围与版面：只在答题相（Diagnostic / setup / 成绩页都没有）；钮在副栏、不碰倒计时与节奏条、
//      触屏隐藏；计时器一行没动（Mock 照走）。

import {
  CAP_JOINERS,
  EXAM_MODE_LABEL,
  EXAM_SHORTCUTS,
  SHORTCUT_KEY,
  SHORTCUT_KEY_FULLWIDTH,
  SHORTCUT_NOTE,
  isCapJoiner,
  isShortcutKey,
  shortcutsFor,
} from '../src/lib/shortcuts.ts';
import { nextFocus } from '../src/components/badge/focusTrap.ts';
import {
  FX_OFF_ROOT,
  cascade,
  declarations,
  overrides,
  parseRules,
  parseTransition,
  stripComments,
  timeMs,
  unwrapGlobal,
  subject,
} from './helpers/css-rules.mjs';
import { attrValue, calls, code, effects, jsxByClass, jsxChildren, jsxOpening, namedFn, stripJsComments } from './helpers/source.mjs';

const EXAM_PATH = 'src/components/exam/ExamApp.tsx';
const CARD_PATH = 'src/components/exam/KeysCard.tsx';
const CARD_CSS = fs.readFileSync('src/components/exam/KeysCard.module.css', 'utf8');
const EXAM_CSS = fs.readFileSync('src/components/exam/Exam.module.css', 'utf8');
// 先剥掉顶上的 @import：parseRules 不认无块的 @ 语句，会把它和紧跟的 :root 粘成一个 @ 块
const GLOBALS = fs.readFileSync('src/app/globals.css', 'utf8').replace(/@import[^;]*;/g, '');

const examSource = fs.readFileSync(EXAM_PATH, 'utf8');
const examSrc = stripJsComments(examSource);
const cardSource = fs.readFileSync(CARD_PATH, 'utf8');

/** 一段 TS 表达式：去类型之后求值，scope 里的名字当外部变量传进去（同 tests/exam-keys） */
function evaluate(expr, scope = {}) {
  const js = ts.transpileModule(`__out = (${expr});`, {
    fileName: 'snippet.tsx',
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const names = Object.keys(scope);
  return new Function(...names, `let __out;\n${js}\nreturn __out;`)(...names.map((n) => scope[n]));
}

const onKeySrc = namedFn(examSrc, 'onKey');
assert.ok(onKeySrc, '找不到 ExamApp 的 onKey');
const sameLabel = evaluate(`function sameLabel${namedFn(examSrc, 'sameLabel')}`);

/** 12 个选项（一道题的上限，A–L 一律归选项）：这样 A–L 与 1–9 两行都落得上 */
const LABELS = [...'ABCDEFGHIJKL'];

/**
 * 真跑 ExamApp 的 onKey：一道 12 选项的题，停在第 1 题（后面还有题，前面没有）。
 * 返回 press(key, 修饰键) → { did: 调了哪些回调, prevented: 有没有拦默认动作 }
 */
function router({ mode = 'practice', graded = false, answer = null, navOpen = false, confirmEnd = false, keysOpen = false } = {}) {
  const log = [];
  const onKey = evaluate(onKeySrc, {
    phase: 'exam',
    q: { answer: LABELS[0], choices: LABELS.map((label) => ({ label, text: '' })) },
    idx: 1,
    mode,
    graded: [graded, graded, graded],
    answers: [answer, answer, answer],
    navOpen,
    confirmEnd,
    keysOpen,
    isShortcutKey,
    sameLabel,
    setNavOpen: (value) => log.push(`setNavOpen(${value})`),
    setConfirmEnd: (value) => log.push(`setConfirmEnd(${value})`),
    setKeysOpen: (value) => log.push(`setKeysOpen(${value})`),
    pressEnter: () => log.push('enter'),
    goto: (i) => log.push(`goto ${i}`),
    selectChoice: (label) => log.push(`select ${label}`),
    toggleFlag: () => log.push('flag'),
  });
  return (key, mods = {}) => {
    log.length = 0;
    let prevented = false;
    onKey({
      key,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      target: { tagName: 'BODY' },
      preventDefault: () => {
        prevented = true;
      },
      ...mods,
    });
    return { did: log.join(', ') || 'none', prevented };
  };
}

/** 按键全集：可打印 ASCII 单字符 + 这些命名键。清单与 onKey 的比对在这个全集上做 */
const NAMED_KEYS = [
  'Enter',
  'Escape',
  'Tab',
  ' ',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Backspace',
  'Delete',
  'Insert',
  'F1',
  'F5',
  'F12',
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'ContextMenu',
  'Dead',
  'Process',
  'Unidentified',
];
const UNIVERSE = [
  ...Array.from({ length: 126 - 33 + 1 }, (_, i) => String.fromCharCode(33 + i)),
  ...NAMED_KEYS,
  // 中文输入法开着时按 ? 给出的全角问号，以及几个邻近的全角标点（它们不该有反应）
  SHORTCUT_KEY_FULLWIDTH,
  '，',
  '。',
  '；',
];

/** 清单在这个模式下声明管的全部按键：'key|shift' → 那一行（shift 不写＝两种都算） */
function declaredPresses(mode) {
  const out = new Map();
  for (const one of shortcutsFor(mode)) {
    for (const press of one.presses) {
      for (const shift of press.shift === undefined ? [false, true] : [press.shift]) {
        const at = `${press.key}|${shift}`;
        assert.ok(!out.has(at), `清单里 ${at} 被两行同时认领：${out.get(at)?.caps.join(' ')} 与 ${one.caps.join(' ')}`);
        out.set(at, one);
      }
    }
  }
  return out;
}

const capsOf = (one) => one.caps.join(' ');

// ================= 1. 防漂移：清单 ↔ onKey 双向 =================

test('the cheat card and the exam key handler cover exactly the same keys, in both modes', () => {
  for (const mode of ['practice', 'mock']) {
    const press = router({ mode });
    const declared = declaredPresses(mode);

    // 方向一：onKey 有反应的按键，清单里都写着。四种处境都扫一遍——Esc 只在有东西可关的时候
    // 才管事（Navigator / 交卷确认 / 速查卡自己），只扫答题中那一种会漏掉它
    const unlisted = [];
    for (const [where, state] of [
      ['答题中', {}],
      ['Navigator 开着', { navOpen: true }],
      ['交卷确认开着', { confirmEnd: true }],
      ['速查卡开着', { keysOpen: true }],
    ]) {
      const there = router({ mode, ...state });
      for (const key of UNIVERSE) {
        const { did } = there(key);
        if (did !== 'none' && !declared.has(`${key}|false`)) unlisted.push(`${where}：${key} → ${did}`);
      }
    }
    assert.deepEqual(unlisted, [], `${mode}：这些键 onKey 管、速查卡没写：\n  ${unlisted.join('\n  ')}`);

    // 方向二：清单里的每个按键都真有反应，而且同一行里的按键做的是同一件事
    // （Esc 只在有东西可关的时候管事，所以它那一行放在 Navigator 开着的处境里按）
    for (const one of shortcutsFor(mode)) {
      const kinds = new Set();
      for (const { key, shift } of one.presses) {
        for (const shiftKey of shift === undefined ? [false, true] : [shift]) {
          const { did } =
            key === 'Escape' ? router({ mode, navOpen: true })(key, { shiftKey }) : press(key, { shiftKey });
          assert.notEqual(
            did,
            'none',
            `${mode}：速查卡写着「${capsOf(one)}」，但 ${shiftKey ? 'Shift+' : ''}${key} 在 onKey 里没人管`,
          );
          kinds.add(did.split(' ')[0]);
        }
      }
      assert.equal(kinds.size, 1, `${mode}：「${capsOf(one)}」这一行里的按键做的不是同一件事：${[...kinds].join(' / ')}`);
    }

    // 方向三：Shift 只在 F 上改变结果（别的键按不按 Shift 一个样，清单因此只写一行）；
    // 改变了结果的那个必须由带 Shift 键帽的那一行单独认领
    const shiftMatters = UNIVERSE.filter((key) => press(key).did !== press(key, { shiftKey: true }).did);
    assert.deepEqual(shiftMatters.sort(), ['F', 'f'], `${mode}：Shift 改变了这些键的结果：${shiftMatters.join(' ')}`);
    for (const key of shiftMatters) {
      const row = declared.get(`${key}|true`);
      assert.ok(row && row.caps.includes('Shift'), `${mode}：Shift+${key} 没有单独一行`);
    }

    // Ctrl / Cmd / Alt：选项键（字母 / 数字）与 ? 一律不认——那是浏览器的组合键。
    // **既有行为**（改动前就如此，这里只是钉住）：Enter 与 ←→↑↓ 的分支排在修饰键守卫之前，
    // 所以 Ctrl+Enter、Alt+← 这类组合仍会批改 / 切题（Alt+← 还撞上浏览器的「后退」）。
    // 不在本批里改：那是答题页既有的键盘路由，动它要连 exam-keys 一起重测，见 §30 的后续建议
    const MODIFIER_BLIND = ['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    for (const mods of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const alive = UNIVERSE.filter((key) => press(key, mods).did !== 'none');
      assert.deepEqual(alive, MODIFIER_BLIND, `${mode}：带了修饰键还有反应的：${alive.join(' ')}`);
      assert.equal(press(SHORTCUT_KEY, mods).did, 'none', `${mode}：带修饰键的 ? 不该开速查卡`);
    }
  }
});

test('the list itself is well formed: every row has keys, caps and a sentence, and both modes get an Enter row', () => {
  for (const one of EXAM_SHORTCUTS) {
    assert.ok(one.caps.length > 0 && one.presses.length > 0, `${capsOf(one)} 缺键帽或按键`);
    assert.ok(one.action.trim().length > 0, `${capsOf(one)} 没写做什么`);
    assert.ok(['both', 'practice', 'mock'].includes(one.mode), `${capsOf(one)} 的 mode 是 ${one.mode}`);
    // 键帽里至少有一枚真键帽（不全是连接符）
    assert.ok(one.caps.some((cap) => !isCapJoiner(cap)), `${capsOf(one)} 全是连接符`);
  }
  for (const mode of ['practice', 'mock']) {
    const rows = shortcutsFor(mode);
    // 同一个模式下键帽不重复（Enter 两行分属两个模式）
    assert.equal(new Set(rows.map(capsOf)).size, rows.length, `${mode} 的键帽有重复`);
    assert.equal(rows.filter((one) => one.caps.includes('Enter')).length, 1, `${mode} 的 Enter 行数`);
    assert.ok(rows.some((one) => one.caps.includes(SHORTCUT_KEY)), `${mode} 没把 ? 自己列进去`);
    assert.ok(EXAM_MODE_LABEL[mode].trim() && SHORTCUT_NOTE[mode].trim(), `${mode} 的标签 / 末注`);
  }
  // 连接符只是排版用的符号，不是键名
  for (const joiner of CAP_JOINERS) assert.ok(isCapJoiner(joiner) && joiner.length <= 1);
});

test('the Enter rows say what pressEnter really does — practice marks first, Mock does not', () => {
  const pressEnterSrc = namedFn(examSrc, 'pressEnter');
  assert.ok(pressEnterSrc, '找不到 pressEnter');
  const run = ({ mode, graded, idx, total = 3 }) => {
    const log = [];
    evaluate(pressEnterSrc, {
      mode,
      graded: Array.from({ length: total }, () => graded),
      idx,
      questions: { length: total },
      gradeCurrent: () => log.push('grade'),
      goto: (i) => log.push(`goto ${i}`),
      setConfirmEnd: (value) => log.push(`confirmEnd ${value}`),
    })();
    return log.join(', ') || 'none';
  };

  // 练习：没批改先批改 → 批改过了去下一题 → 最后一题弹交卷确认
  assert.equal(run({ mode: 'practice', graded: false, idx: 0 }), 'grade');
  assert.equal(run({ mode: 'practice', graded: true, idx: 0 }), 'goto 1');
  assert.equal(run({ mode: 'practice', graded: true, idx: 2 }), 'confirmEnd true');
  // Mock：没有批改这一步，一路下一题，最后一题弹交卷确认
  assert.equal(run({ mode: 'mock', graded: false, idx: 0 }), 'goto 1');
  assert.equal(run({ mode: 'mock', graded: false, idx: 2 }), 'confirmEnd true');

  const enterRow = (mode) => shortcutsFor(mode).find((one) => one.caps.includes('Enter'));
  assert.match(enterRow('practice').action, /mark/i, '练习模式的 Enter 先批改，卡上得写出来');
  assert.doesNotMatch(enterRow('mock').action, /mark/i, 'Mock 没有批改这一步，别写成有');
  for (const mode of ['practice', 'mock']) {
    assert.match(enterRow(mode).action, /End Exam/, '最后一题上按 Enter 弹的是交卷确认（屏幕上那颗钮写 End Exam）');
  }
  // 练习模式批改之后选项就锁了：卡上那句末注说到了这件事。
  // ↑↓ 在 onKey 里就挡住；字母 / 数字照常路由到 selectChoice，锁在 selectChoice 第一行
  assert.match(SHORTCUT_NOTE.practice, /lock/i);
  const locked = router({ graded: true, answer: 'B' });
  for (const key of ['ArrowDown', 'ArrowUp']) assert.equal(locked(key).did, 'none', `批改后按 ${key}`);
  const pick = (graded) => {
    const log = [];
    evaluate(namedFn(examSrc, 'selectChoice'), {
      mode: 'practice',
      graded: [graded],
      idx: 0,
      setAnswers: () => log.push('answer'),
      commandPet: () => log.push('pet'),
    })('A');
    return log.join(', ') || 'none';
  };
  assert.equal(pick(true), 'none', '批改之后点 / 按选项都不该改答案');
  assert.match(pick(false), /answer/);
});

// ================= 2. 开着时答题快捷键全失效 =================

test('while the card is up every answering shortcut is dead: only Esc and another ? get through', () => {
  for (const mode of ['practice', 'mock']) {
    const press = router({ mode, keysOpen: true });
    const alive = [];
    for (const key of UNIVERSE) {
      for (const shiftKey of [false, true]) {
        const { did } = press(key, { shiftKey });
        if (did !== 'none') alive.push(`${shiftKey ? 'Shift+' : ''}${key} → ${did}`);
      }
    }
    assert.deepEqual(
      alive.sort(),
      [
        '? → setKeysOpen(false)',
        'Escape → setKeysOpen(false)',
        'Shift+? → setKeysOpen(false)',
        'Shift+Escape → setKeysOpen(false)',
        'Shift+？ → setKeysOpen(false)',
        '？ → setKeysOpen(false)',
      ],
      `${mode}：速查卡开着时还有反应的键：\n  ${alive.join('\n  ')}`,
    );
    // 点名要求的三样：按 A 不选项、Enter 不批改、→ 不切题
    for (const key of ['a', 'A', '1', 'Enter', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) {
      assert.equal(press(key).did, 'none', `${mode}：速查卡开着时按 ${key}`);
    }
    assert.equal(press('F', { shiftKey: true }).did, 'none', '标记也不穿透');
    // 关掉它的那两下拦下默认动作；组合键归浏览器
    assert.equal(press('Escape').prevented, true);
    assert.equal(press(SHORTCUT_KEY).prevented, true);
    for (const mods of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      assert.equal(press('Escape', mods).did, 'none');
      assert.equal(press(SHORTCUT_KEY, mods).did, 'none');
    }
    // 焦点在配色下拉框里时按键归控件（和关着时一个规矩）
    for (const tagName of ['SELECT', 'INPUT', 'TEXTAREA']) {
      assert.equal(press('Escape', { target: { tagName } }).did, 'none');
    }
  }
});

test('? toggles the card whatever Shift does, and never collides with Shift+F or the other overlays', () => {
  assert.equal(SHORTCUT_KEY, '?');
  assert.equal(SHORTCUT_KEY_FULLWIDTH, '？');
  // 半角与全角都算：中文输入法开着时按出来的是全角那一个（交叉审查 2026-11-19）
  for (const key of ['?', '？']) assert.equal(isShortcutKey(key), true, key);
  for (const junk of ['/', '', 'Shift', 'F', 'Escape', '。']) assert.equal(isShortcutKey(junk), false, junk);

  const press = router();
  // 开：按不按 Shift 都算（美式键盘上 ? 是 Shift+/，别的布局可能不按 Shift）
  assert.deepEqual(press('?'), { did: 'setKeysOpen(true)', prevented: true });
  assert.deepEqual(press('?', { shiftKey: true }), { did: 'setKeysOpen(true)', prevented: true });
  assert.deepEqual(press('？'), { did: 'setKeysOpen(true)', prevented: true }, '全角问号照样开');
  assert.deepEqual(router({ keysOpen: true })('？'), { did: 'setKeysOpen(false)', prevented: true }, '全角问号照样关');
  // 不和现有的键冲突：Shift+F 照常标记，f 照常选 F 项，/ 与别的全角标点什么都不做
  assert.equal(press('F', { shiftKey: true }).did, 'flag');
  assert.equal(press('f').did, 'select F');
  assert.equal(press('/').did, 'none');
  for (const near of ['，', '。', '；']) assert.equal(press(near).did, 'none', near);
  // Navigator / 交卷确认开着时不插队（那两个浮层只认 Esc）
  for (const overlay of [{ navOpen: true }, { confirmEnd: true }]) {
    assert.equal(router(overlay)('?').did, 'none');
    assert.equal(router(overlay)('Escape').did, 'setNavOpen(false), setConfirmEnd(false)');
  }
  // 答题相之外一律不接（设置页 / 成绩页 / Diagnostic 走的是别的返回体）
  const onKeyBody = code(onKeySrc);
  assert.match(onKeyBody, /if \(phase !== 'exam' \|\| !q\) return;/);
  assert.ok(onKeyBody.indexOf("phase !== 'exam'") < onKeyBody.indexOf('keysOpen'), '相位守卫得排在最前');
  // 键名只从 lib/shortcuts 来：ExamApp 里没有写死的 '?'
  assert.match(onKeyBody, /isShortcutKey\(/);
  assert.doesNotMatch(onKeyBody.replace(/isShortcutKey\(\w+(?:\.\w+)*\)/g, ''), /'\?'/);
});

test('holding ? down flips the card once, not once per repeat (交叉审查 2026-11-19)', () => {
  // ? 是开关键：自动重复要是也翻，按住不放卡片就按重复率来回开关（约 15Hz 闪烁，
  // 松手是开是关全看重复了奇数次还是偶数次）。两个分支都只认第一下，但照样拦默认动作
  for (const mode of ['practice', 'mock']) {
    const closed = router({ mode });
    const open = router({ mode, keysOpen: true });
    // 关着：第一下开，按住不放的后续重复什么都不做
    assert.deepEqual(closed(SHORTCUT_KEY), { did: 'setKeysOpen(true)', prevented: true });
    assert.deepEqual(closed(SHORTCUT_KEY, { repeat: true }), { did: 'none', prevented: true }, `${mode}：按住 ? 又开了一次`);
    assert.deepEqual(closed(SHORTCUT_KEY_FULLWIDTH, { repeat: true }), { did: 'none', prevented: true });
    // 开着：第一下关，按住不放的后续重复同样不动（卡片不会在手底下闪）
    assert.deepEqual(open(SHORTCUT_KEY), { did: 'setKeysOpen(false)', prevented: true });
    assert.deepEqual(open(SHORTCUT_KEY, { repeat: true }), { did: 'none', prevented: true }, `${mode}：按住 ? 把卡片关掉了`);
    assert.deepEqual(open(SHORTCUT_KEY_FULLWIDTH, { repeat: true }), { did: 'none', prevented: true });
    // 关卡那一段整段忽略自动重复，Esc 也一样：第一下就关掉了，后面的重复没有第二件事可做
    assert.deepEqual(open('Escape'), { did: 'setKeysOpen(false)', prevented: true });
    assert.deepEqual(open('Escape', { repeat: true }), { did: 'none', prevented: true });
    // 旗标那条的既有判据没被碰坏
    assert.equal(closed('F', { shiftKey: true }).did, 'flag');
    assert.equal(closed('F', { shiftKey: true, repeat: true }).did, 'none');
    // 选项与切题照旧不看 repeat（按住 ↓ 连着挪选中、按住 → 连着翻页是本来就有的手感）
    assert.equal(closed('a', { repeat: true }).did, 'select A');
    assert.equal(closed('ArrowRight', { repeat: true }).did, 'goto 2');
  }
});

// ================= 3. 弹层 =================

/** CSS Module 的类名就是键名本身 */
const STYLES = new Proxy({}, { get: (_, key) => (typeof key === 'string' ? key : undefined) });

/**
 * 把 KeysCard 整份去类型、转成 CommonJS 跑起来：react 的钩子换成可控的替身
 * （useRef 记下来，测试好把假元素塞进去；useEffect 攒着，要跑的时候再跑），lib 用真的
 */
function loadCard({ mode = 'practice', onClose = () => {} } = {}) {
  const js = ts.transpileModule(cardSource, {
    fileName: CARD_PATH,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const refs = [];
  const pending = [];
  const modules = {
    react: {
      useId: () => ':r1:',
      useRef: (initial) => {
        const ref = { current: initial ?? null };
        refs.push(ref);
        return ref;
      },
      useEffect: (fn) => pending.push(fn),
    },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    '@/components/badge/focusTrap': { nextFocus },
    '@/lib/shortcuts': {
      EXAM_MODE_LABEL,
      SHORTCUT_KEY,
      SHORTCUT_NOTE,
      isCapJoiner,
      shortcutsFor,
    },
    './KeysCard.module.css': { __esModule: true, default: STYLES },
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', js)(
    (name) => {
      assert.ok(name in modules, `KeysCard 引了测试没准备的模块 ${name}`);
      return modules[name];
    },
    module,
    module.exports,
  );
  const tree = module.exports.default({ mode, onClose });
  return { tree, refs, effects: pending, Button: module.exports.KeysButton };
}

/** 渲染树里按条件找元素（子节点在 props.children） */
function walk(node, pick, out = []) {
  if (Array.isArray(node)) {
    for (const one of node) walk(one, pick, out);
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  if (pick(node)) out.push(node);
  walk(node.props?.children, pick, out);
  return out;
}
const byClass = (tree, cls) => walk(tree, (n) => String(n.props?.className ?? '').split(/\s+/).includes(cls));
const textOf = (node) =>
  Array.isArray(node)
    ? node.map(textOf).join('')
    : node && typeof node === 'object'
      ? textOf(node.props?.children)
      : node == null || node === false
        ? ''
        : String(node);

test('the card is a modal dialog with a title, and every row on it comes from lib/shortcuts', () => {
  for (const mode of ['practice', 'mock']) {
    const { tree } = loadCard({ mode });
    const [panel] = walk(tree, (n) => n.props?.role === 'dialog');
    assert.ok(panel, `${mode}：没有 role="dialog"`);
    assert.equal(panel.props['aria-modal'], 'true');
    const [title] = walk(tree, (n) => n.type === 'h2');
    assert.ok(title, '弹层得有标题');
    assert.equal(panel.props['aria-labelledby'], title.props.id, '标题没和对话框关联');
    assert.match(textOf(title), /Keyboard shortcuts/);
    assert.match(textOf(title), new RegExp(EXAM_MODE_LABEL[mode]), '标题里得说清是哪种模式');
    assert.equal(panel.props.tabIndex, -1, '面板要能接住焦点（读屏这才念得到标题）');

    // 一行一条，顺序就是清单的顺序；键帽是 <kbd>，连接符不是
    const rows = byClass(tree, 'row');
    const wanted = shortcutsFor(mode);
    assert.equal(rows.length, wanted.length, `${mode}：卡上 ${rows.length} 行，清单 ${wanted.length} 行`);
    for (const [at, row] of rows.entries()) {
      const one = wanted[at];
      const caps = walk(row, (n) => n.type === 'kbd').map(textOf);
      assert.deepEqual(caps, one.caps.filter((cap) => !isCapJoiner(cap)), `第 ${at + 1} 行的键帽`);
      for (const joiner of one.caps.filter(isCapJoiner)) {
        assert.ok(textOf(byClass(row, 'joiner')).includes(joiner), `第 ${at + 1} 行的连接符 ${joiner} 没画`);
      }
      assert.equal(textOf(byClass(row, 'what')), one.action, `第 ${at + 1} 行的说明`);
    }
    // 末注与模式对得上；关卡片的那颗钮在
    assert.equal(textOf(byClass(tree, 'note')), SHORTCUT_NOTE[mode]);
    assert.equal(textOf(byClass(tree, 'closeBtn')), 'Close');
    assert.equal(byClass(tree, 'closeBtn')[0].props.type, 'button');
    // 清单渲染，不是另抄一份
    assert.match(code(cardSource), /shortcutsFor\(mode\)\.map\(/);
  }

  // 组件自己不写键名：字符串字面量里没有键名，? 也只从 SHORTCUT_KEY 来。
  // 那颗钮的 onKeyDown 例外——它比的是「这一下归不归按钮自己」（Enter / 空格），
  // 不是画在卡上的键名，所以先把那一段整个摘掉再扫
  const guard = attrValue(jsxByClass(cardSource, 'keysBtn')[0].attrs.get('onKeyDown'));
  assert.match(guard, /stopPropagation/, '那颗钮的 onKeyDown 不见了');
  const literals = [...stripJsComments(cardSource).replace(guard, '').matchAll(/'([^'\\\n]*)'|"([^"\\\n]*)"/g)].map((m) => m[1] ?? m[2]);
  for (const one of literals) {
    assert.doesNotMatch(one, /^\?$|Enter|Esc|Shift|Arrow/, `速查卡里自己写了键名「${one}」——键名只能从 lib/shortcuts 来`);
  }
});

test('clicking the dim closes the card; clicking the panel does not', () => {
  let closed = 0;
  const { tree } = loadCard({ onClose: () => closed++ });
  const [overlay] = byClass(tree, 'overlay');
  assert.ok(overlay, '没有遮罩层');
  overlay.props.onClick();
  assert.equal(closed, 1, '点遮罩要关');
  const [panel] = walk(tree, (n) => n.props?.role === 'dialog');
  let stopped = false;
  panel.props.onClick({ stopPropagation: () => (stopped = true) });
  assert.equal(stopped, true, '点面板不该冒到遮罩上');
  assert.equal(closed, 1);
  // 「Close」也是同一条路径
  byClass(tree, 'closeBtn')[0].props.onClick();
  assert.equal(closed, 2);
});

test('the card takes focus, keeps Tab inside itself, and hands focus back when it closes', (t) => {
  const log = [];
  const element = (name) => ({ name, focus: () => log.push(name) });
  const opener = element('opener');
  const listeners = [];
  const realWindow = globalThis.window;
  const realDocument = globalThis.document;
  t.after(() => {
    globalThis.window = realWindow;
    globalThis.document = realDocument;
  });

  const { refs, effects: pending } = loadCard();
  assert.equal(refs.length, 2, 'KeysCard 应当只有面板与「Close」两个 ref');
  const [panel, close] = refs;
  panel.current = element('panel');
  close.current = element('close');

  globalThis.document = { activeElement: opener };
  globalThis.window = {
    addEventListener: (type, fn) => listeners.push([type, fn]),
    removeEventListener: (type, fn) => {
      const at = listeners.findIndex(([t2, f2]) => t2 === type && f2 === fn);
      if (at >= 0) listeners.splice(at, 1);
    },
  };

  const cleanups = pending.map((fn) => fn());
  // 焦点进了弹层
  assert.deepEqual(log, ['panel']);
  assert.deepEqual(listeners.map(([type]) => type), ['keydown']);

  const [, onKey] = listeners[0];
  const key = (name, mods = {}) => {
    let prevented = false;
    log.length = 0;
    onKey({ key: name, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, preventDefault: () => (prevented = true), ...mods });
    return { prevented, focused: log.join(',') };
  };

  // 焦点在面板上时 Tab 去「Close」；之后 Tab / Shift+Tab 都停在它上面（首尾相接，跑不出弹层）
  assert.deepEqual(key('Tab'), { prevented: true, focused: 'close' });
  globalThis.document.activeElement = close.current;
  assert.deepEqual(key('Tab'), { prevented: true, focused: 'close' });
  assert.deepEqual(key('Tab', { shiftKey: true }), { prevented: true, focused: 'close' });
  // 不是 Tab 的一概不拦（Esc 与 ? 归 ExamApp 的 onKey 统一管）
  for (const name of ['Escape', '?', 'a', 'Enter', 'ArrowRight']) {
    assert.deepEqual(key(name), { prevented: false, focused: '' }, name);
  }
  // 浏览器 / 系统的组合键不拦
  assert.deepEqual(key('Tab', { altKey: true }), { prevented: false, focused: '' });

  // 关掉（卸载）：焦点还给打开前那个元素，监听摘干净
  log.length = 0;
  for (const fn of cleanups) fn?.();
  assert.deepEqual(log, ['opener']);
  assert.deepEqual(listeners, []);
});

// ================= 4. 安静 =================

test('the card fades in once, opacity only, at most 150ms, and just appears under reduced motion or effects off', () => {
  const rules = parseRules(stripComments(CARD_CSS));
  // 动效只有一处：整层的淡入
  const animated = rules
    .filter((rule) => !rule.inReduced && !/^@keyframes/.test(rule.at ?? ''))
    .filter((rule) => declarations(rule.body).some(([prop, value]) => prop.startsWith('animation') && !/^none\b/.test(value)));
  assert.deepEqual(animated.map((rule) => rule.selector.trim()), ['.overlay']);

  const anim = cascade(CARD_CSS, '.overlay').animation;
  assert.ok(anim, '淡入不见了');
  const tokens = anim.split(/\s+/);
  const duration = tokens.find((one) => /^-?(?:\d*\.)?\d+m?s$/.test(one));
  assert.ok(timeMs(duration) > 0 && timeMs(duration) <= 150, `淡入 ${duration} 超了 150ms`);
  assert.doesNotMatch(anim, /\binfinite\b/);
  const name = tokens[0];
  const frames = rules.filter((rule) => rule.at === `@keyframes ${name}`);
  assert.ok(frames.length >= 2, `@keyframes ${name} 不见了`);
  for (const frame of frames) {
    assert.deepEqual(Object.keys(Object.fromEntries(declarations(frame.body))), ['opacity'], `@keyframes ${name} 动了 opacity 以外的东西`);
  }
  // 过渡一条都没有（答题页不要多余的动静；操作反馈由浏览器默认给）
  for (const rule of rules) {
    for (const [prop, value] of declarations(rule.body)) {
      if (prop === 'transition' || prop.startsWith('transition-')) {
        assert.deepEqual(parseTransition(value), [], `${rule.selector.trim()} 带了过渡 ${value}`);
      }
    }
  }

  // 减动效 / 光效关：关闭规则在层叠上真的赢（口径与全仓那两道闸同一套）
  const base = rules.find((rule) => !rule.inReduced && rule.selector.trim() === '.overlay');
  assert.ok(base, '基础的 .overlay 规则不见了');
  const off = (pick, allow) =>
    rules.some(
      (rule) =>
        pick(rule) &&
        declarations(rule.body).some(([prop, value]) => prop === 'animation' && value === 'none') &&
        rule.selector.split(',').some((sel) => overrides(rule, sel, base, '.overlay', { allow })),
    );
  assert.ok(off((rule) => rule.inReduced), '减动效块里没有真正压住淡入');
  assert.ok(
    off((rule) => !rule.inReduced && /\[data-fx='off'\]/.test(rule.selector), FX_OFF_ROOT),
    '光效关没有真正压住淡入',
  );
});

test('nothing on the card glows: no shadow, no filter, no blend mode, no loop', () => {
  for (const rule of parseRules(stripComments(CARD_CSS))) {
    for (const [prop, value] of declarations(rule.body)) {
      assert.ok(
        !['box-shadow', 'text-shadow', 'filter', 'backdrop-filter', '-webkit-backdrop-filter', 'mix-blend-mode'].includes(prop),
        `${rule.selector.trim()} 带了 ${prop}`,
      );
      if (prop.startsWith('animation')) assert.doesNotMatch(value, /\binfinite\b/, `${rule.selector.trim()} 是无限循环`);
    }
  }
});

// ================= 5. 版面、对比度、范围 =================

test('a quiet ? button sits in the exam subbar, says what it does, and is gone on a touch screen', () => {
  const exam = code(examSource);
  // 恰好一颗，就在副栏里
  assert.equal([...exam.matchAll(/<KeysButton\b/g)].length, 1, '速查钮只该有一颗');
  const [subbar] = jsxByClass(examSource, 'cbtSubbar');
  assert.ok(subbar, '副栏不见了');
  assert.match(code(jsxChildren(examSource, subbar)), /<KeysButton\b/, '速查钮不在副栏里');
  // 顶栏那一行（标题 / 倒计时 / 节奏条 / 题号）一个新节点都没加：高度与版面不受影响
  const [right] = jsxByClass(examSource, 'cbtHeaderRight');
  assert.doesNotMatch(code(jsxChildren(examSource, right)), /Keys(Button|Card)/, '倒计时与节奏条那一栏别塞东西');
  assert.match(code(jsxChildren(examSource, right)), /Time Remaining[\s\S]*<PaceBar/, '顶栏右栏的次序没保住');
  // 旗标钮仍是副栏里唯一的 .subbarBtn（tests/exam-keys 钉着这一条：速查钮自带类，不蹭它）
  assert.equal(jsxByClass(examSource, 'subbarBtn').length, 1);

  const wired = jsxOpening(exam, '<KeysButton');
  assert.equal(attrValue(wired.attrs.get('open')), 'keysOpen');
  assert.match(attrValue(wired.attrs.get('onToggle')), /setKeysOpen\(\(on\) => !on\)/, '点一下要能翻过去（开 / 关同一颗）');

  const [button] = jsxByClass(cardSource, 'keysBtn');
  assert.ok(button, '速查钮不见了');
  assert.equal(button.name, 'button');
  assert.equal(attrValue(button.attrs.get('type')), 'button');
  // 读屏：标签说它是什么（不随开关变，状态由 aria-expanded 表达）、报出快捷键、说清弹出来的是对话框
  assert.equal(attrValue(button.attrs.get('aria-label')), 'Keyboard shortcuts');
  assert.equal(attrValue(button.attrs.get('aria-keyshortcuts')), 'SHORTCUT_KEY');
  assert.equal(attrValue(button.attrs.get('aria-haspopup')), 'dialog');
  assert.equal(attrValue(button.attrs.get('aria-expanded')), 'open');
  assert.ok(button.attrs.get('title'), '悬停提示（鼠标用户发现 ? 的地方）');

  // 版面：和旗标钮同一个字号与上下内边距——副栏不会因为多这一颗而变高
  const mine = cascade(CARD_CSS, '.keysBtn');
  const flag = cascade(EXAM_CSS, '.subbarBtn');
  assert.equal(mine['font-size'], flag['font-size']);
  assert.equal(mine['padding-top'], flag['padding-top']);
  assert.equal(mine['padding-bottom'], flag['padding-bottom']);
  assert.equal(mine.color, flag.color, '副栏是固定蓝底白字，这颗跟着');
  // 触屏没有物理键盘：整颗不画
  assert.equal(cascade(CARD_CSS, '.keysBtn', { media: '(hover: none) and (pointer: coarse)' }).display, 'none');
  // 320 档也不画：那一档副栏刚好一行，多这一颗就把旗标那行挤折行（实测 36 → 57px）。
  // 界限划在 360：375 装得下。隐藏的只是这颗钮，? 键照旧
  assert.equal(cascade(CARD_CSS, '.keysBtn', { media: '(max-width: 360px)' }).display, 'none');
  // 窄屏：键名列与说明改成上下两行（7.2rem 的键名列会把长句挤成一个词一行）
  assert.equal(cascade(CARD_CSS, '.row', { media: '(max-width: 430px)' })['grid-template-columns'], '1fr');
  // 面板不超出窄屏：宽度带 100% 的上限，外面还有一道外边距
  assert.match(cascade(CARD_CSS, '.panel').width, /min\(.*100%\)/);
});

test('Enter on the ? button opens the card instead of marking the question (交叉审查 2026-11-19)', () => {
  const { Button } = loadCard();
  let toggled = 0;
  const button = Button({ open: false, onToggle: () => toggled++ });
  assert.equal(button.type, 'button');
  // 浏览器对焦点按钮的默认激活（Enter / 空格 → click）照旧走 onClick
  button.props.onClick();
  assert.equal(toggled, 1);

  // Enter / 空格：拦下冒泡，别让这一下再被 window 上那个答题页的 onKey 收走
  const fire = (key) => {
    let stopped = 0;
    button.props.onKeyDown({ key, stopPropagation: () => stopped++ });
    return stopped;
  };
  assert.equal(fire('Enter'), 1, '焦点在这颗钮上按 Enter，不该再传到答题页的键盘流');
  assert.equal(fire(' '), 1, '空格同理');
  // 别的键照旧交给全局那一处路由（? 关卡、Esc、←→ 切题都还管用）
  for (const key of [SHORTCUT_KEY, SHORTCUT_KEY_FULLWIDTH, 'Escape', 'ArrowRight', 'a', 'Tab']) {
    assert.equal(fire(key), 0, key);
  }

  // 为什么非拦不可：全局 onKey 的目标守卫只放过 INPUT / SELECT / TEXTAREA，
  // 焦点在按钮上时 Enter 照样被当成答题页的 Enter（批改 / 下一题）。
  // 这是 main 上就有的口径（旗标钮上按 Enter 会跳下一题），本批没动它，只在这颗新钮上就地拦住
  const press = router();
  assert.equal(press('Enter', { target: { tagName: 'BUTTON' } }).did, 'enter');
});

/** 颜色值 → [r, g, b, a]（var() 按 env 展开，同 tests/pace） */
function parseColor(value, env) {
  let v = String(value ?? '').trim();
  for (let i = 0; i < 5 && /var\(/.test(v); i++) {
    v = v.replace(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g, (_, name, fallback) => {
      assert.ok(name in env || fallback, `token ${name} 没定义`);
      return env[name] ?? fallback;
    });
  }
  let m = v.match(/^#([0-9a-f]{3})$/i);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16)).concat(1);
  m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number.parseFloat(m[4]) / 100 : Number(m[4]);
    return [Number(m[1]), Number(m[2]), Number(m[3]), alpha];
  }
  if (v === 'white') return [255, 255, 255, 1];
  throw new Error(`认不出的颜色：${value} → ${v}`);
}
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(fg, bg) {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
/** 三套主题的 token：浅色是 :root 本身，另两套在它上面覆盖 */
function tokens(theme) {
  const base = cascade(GLOBALS, ':root');
  return theme === 'light' ? base : { ...base, ...cascade(GLOBALS, `:root[data-theme="${theme}"]`) };
}

test('the card reads at AA in light, dark and sepia — body text, key caps and the small print', () => {
  const panel = cascade(CARD_CSS, '.panel');
  const kbd = cascade(CARD_CSS, '.kbd');
  const figures = [];
  for (const theme of ['light', 'dark', 'sepia']) {
    const env = tokens(theme);
    const surface = parseColor(panel.background, env);
    assert.equal(surface[3], 1, '面板底色得是不透明的（身后是答题页）');
    const capBg = over(parseColor(kbd.background, env), surface);
    for (const [name, fg, bg] of [
      ['正文 / 面板', panel.color, surface],
      ['键帽 / 键帽底', kbd.color, capBg],
      ['末注 / 面板', cascade(CARD_CSS, '.note').color, surface],
      ['模式标签 / 面板', cascade(CARD_CSS, '.mode').color, surface],
      ['连接符 / 面板', cascade(CARD_CSS, '.joiner').color, surface],
      ['Close / 面板', cascade(CARD_CSS, '.closeBtn').color, over(parseColor(cascade(CARD_CSS, '.closeBtn').background, env), surface)],
    ]) {
      const ratio = contrast(over(parseColor(fg, env), bg), bg);
      figures.push(`${theme} ${name} ${ratio.toFixed(2)}`);
      assert.ok(ratio >= 4.5, `${theme}：${name} 只有 ${ratio.toFixed(2)} : 1`);
    }
  }
  // 三套主题都算过（不是只跑了浅色）
  assert.equal(new Set(figures.map((one) => one.split(' ')[0])).size, 3);
});

test('the card never pauses the exam: the clock, the deadline and the auto-submit know nothing about it', () => {
  const exam = code(examSource);
  // 计时相关的三个 effect（每秒 tick、回前台重算、归零交卷）都不认 keysOpen
  const timers = effects(exam).filter((one) => /setInterval|remainingSeconds|visibilitychange|secondsLeft > 0/.test(one.body));
  assert.ok(timers.length >= 3, `只找到 ${timers.length} 个计时 effect`);
  for (const one of timers) {
    assert.doesNotMatch(one.body, /keysOpen/, '计时器不该认速查卡');
    assert.ok(!(one.deps ?? []).includes('keysOpen'), '速查卡不该进计时 effect 的依赖');
  }
  // 卡片组件自己也不碰时间
  assert.doesNotMatch(code(cardSource), /setInterval|clearInterval|setTimeout|Date\.now|secondsLeft|deadline/);
  // 时间到自动交卷时它可能正开着：交卷顺手把它收起来（否则下一场一开考就是开着的）
  const finish = calls(exam, 'useCallback').find((one) => /setPhase\('result'\)/.test(one.args));
  assert.ok(finish, '找不到 finish');
  assert.match(finish.args, /setKeysOpen\(false\)/);
});

test('only the answering phase has it: not the lobby, not the result page, not the diagnostic', () => {
  const exam = code(examSource);
  assert.equal([...exam.matchAll(/<KeysCard\b/g)].length, 1, '速查卡只该挂一处');
  // 关着时一个节点都没有
  assert.match(exam, /\{keysOpen && <KeysCard mode=\{mode\} onClose=\{\(\) => setKeysOpen\(false\)\} \/>\}/);
  // 在答题相那一段返回体里：setup / 成绩页 / Diagnostic 的返回体都在它前面
  const examUi = examSource.indexOf('CBT 考试界面');
  assert.ok(examUi > 0);
  for (const tag of ['<KeysCard', '<KeysButton']) {
    assert.ok(examSource.indexOf(tag) > examUi, `${tag} 不在答题相那一段里`);
  }
  // Diagnostic 是另一套单向规则（无旗标、无批改、逐题倒计时），不接这张卡
  const runner = code(fs.readFileSync('src/components/diagnostic/DiagnosticRunner.tsx', 'utf8'));
  assert.doesNotMatch(runner, /Keys(Card|Button)|lib\/shortcuts/);
  for (const file of ['src/components/setup/SetupPanel.tsx', 'src/components/result/ReviewSection.tsx']) {
    assert.doesNotMatch(code(fs.readFileSync(file, 'utf8')), /Keys(Card|Button)/, file);
  }
  // 清单是答题页的事，不进大厅的双语字典（顶栏通篇英文、不随界面语言切换，见 lib/shortcuts 开头）
  assert.doesNotMatch(code(fs.readFileSync('src/lib/i18n.ts', 'utf8')), /shortcutsFor|EXAM_SHORTCUTS/);
  // 样式自带一份，没往 Exam.module.css 追加（那份文件另有会话在动）
  assert.doesNotMatch(EXAM_CSS, /keysBtn|keysIn/);
  assert.ok(parseRules(stripComments(CARD_CSS)).every((rule) => subject(unwrapGlobal(rule.selector)) !== 'subbarBtn'));
});
