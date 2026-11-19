// 答题页快捷键的唯一出处（Design §30，P12）：按 ? 弹出的速查卡（components/exam/KeysCard.tsx）
// 照这张表渲染，ExamApp 的全局键盘处理（onKey）用这里的 SHORTCUT_KEY 认那一下「?」。
//
// 这张表必须和 ExamApp 的 onKey / pressEnter 的真实行为一字不差——所以每一行除了给人看的键帽与说明，
// 还带一份给机器看的 presses（按 KeyboardEvent.key 与 Shift 写）。tests/exam-shortcuts.test.mjs
// 把 onKey 原样取出真按一遍：表里声明的每个按键都得真有反应，onKey 有反应的按键表里也不许漏。
//
// 文案写英文：答题页顶栏通篇英文（Time Remaining / Elapsed / N of 20 / Flag for Review /
// Color Scheme / On pace），且不随界面语言切换；i18n.ts 的字典只覆盖大厅（见那份文件开头）。
// 速查卡长在顶栏那颗钮底下，按「和周围不一致时以周围为准」跟着写英文，同样不进 i18n。
//
// 纯数据 + 纯函数、零依赖：node --test 直接读。

/** 速查卡的开关键。看 e.key，与 Shift 无关——美式键盘上 ? 是 Shift+/，别的布局上可能不按 Shift */
export const SHORTCUT_KEY = '?';

/** 全角问号：中文输入法开着时按下那一下给出的就是它，照样算在开关速查卡 */
export const SHORTCUT_KEY_FULLWIDTH = '？';

/** 这一下是不是在开 / 关速查卡（传 e.key；修饰键由调用方自己挡，Ctrl+? 不算） */
export const isShortcutKey = (key: string): boolean =>
  key === SHORTCUT_KEY || key === SHORTCUT_KEY_FULLWIDTH;

/** 答题页的两种模式。Diagnostic 是另一套单向规则，不在这张表里（见 §30 的范围） */
export type ExamMode = 'practice' | 'mock';

/** 一行管的一种按键：按 KeyboardEvent.key 写；shift 不写＝按不按 Shift 都是这个行为 */
export interface ShortcutPress {
  key: string;
  shift?: boolean;
}

export interface ExamShortcut {
  /** 键帽，从左到右；CAP_JOINERS 里的那几个是连接符，画在键帽外面 */
  caps: readonly string[];
  /** 这一行真正管的按键（测试照它逐个按一遍 onKey） */
  presses: readonly ShortcutPress[];
  /** 做什么 */
  action: string;
  /** 'both'＝练习与 Mock 同一个行为；否则只在那个模式下列出 */
  mode: ExamMode | 'both';
}

/** 键帽之间的连接符：原样写在键帽外面，不画成键帽 */
export const CAP_JOINERS: readonly string[] = ['…', '+', '/'];

export const isCapJoiner = (cap: string): boolean => CAP_JOINERS.includes(cap);

/** 选项字母的上限：一道题最多 12 个选项，A–L 一律归选项（旗标在 Shift+F，见下） */
const OPTION_LETTERS = 'ABCDEFGHIJKL';

/** 不按 Shift 的 A–L（大小写都算：CapsLock 开着时 e.key 也是大写，那仍是在选选项） */
const letterPresses: readonly ShortcutPress[] = [...OPTION_LETTERS].flatMap((cap) => [
  { key: cap, shift: false },
  { key: cap.toLowerCase(), shift: false },
]);

/** 1–9：按位置选第 n 个选项 */
const digitPresses: readonly ShortcutPress[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ key: String(n) }));

/**
 * 全部快捷键。顺序就是速查卡上从上到下的顺序：先选答案，再走题，再是 Enter 那一下，
 * 最后是标记与这张卡自己。
 *
 * Enter 分两行写：练习模式先批改、批改过了才去下一题（pressEnter 的三段），Mock 没有批改这一步。
 * 两种模式最后一题上按 Enter 都是弹交卷确认（屏幕上那颗钮写 End Exam）。
 */
export const EXAM_SHORTCUTS: readonly ExamShortcut[] = [
  {
    caps: ['A', '…', 'L'],
    presses: letterPresses,
    action: 'Pick the option with that letter',
    mode: 'both',
  },
  {
    caps: ['1', '…', '9'],
    presses: digitPresses,
    action: 'Pick an option by its position',
    mode: 'both',
  },
  {
    caps: ['↑', '↓'],
    presses: [{ key: 'ArrowUp' }, { key: 'ArrowDown' }],
    action: 'Move the selection through the options',
    mode: 'both',
  },
  {
    caps: ['←', '→'],
    presses: [{ key: 'ArrowLeft' }, { key: 'ArrowRight' }],
    action: 'Previous / next question',
    mode: 'both',
  },
  {
    caps: ['Enter'],
    presses: [{ key: 'Enter' }],
    action: 'Mark this question, then move on (End Exam on the last one)',
    mode: 'practice',
  },
  {
    caps: ['Enter'],
    presses: [{ key: 'Enter' }],
    action: 'Next question (End Exam on the last one)',
    mode: 'mock',
  },
  {
    caps: ['Shift', '+', 'F'],
    presses: [
      { key: 'F', shift: true },
      { key: 'f', shift: true },
    ],
    action: 'Flag this question for review',
    mode: 'both',
  },
  {
    // 键帽上只画半角的 ?；全角那一下也认（中文输入法开着时按出来的就是它），不另画一枚
    caps: [SHORTCUT_KEY],
    presses: [{ key: SHORTCUT_KEY }, { key: SHORTCUT_KEY_FULLWIDTH }],
    action: 'Show or hide this card',
    mode: 'both',
  },
  {
    caps: ['Esc'],
    presses: [{ key: 'Escape' }],
    action: 'Close this card, the Navigator or the End Exam prompt',
    mode: 'both',
  },
];

/** 这个模式下列出哪几行 */
export function shortcutsFor(mode: ExamMode): ExamShortcut[] {
  return EXAM_SHORTCUTS.filter((one) => one.mode === 'both' || one.mode === mode);
}

/** 速查卡标题旁边那半句：现在是哪种模式 */
export const EXAM_MODE_LABEL: Record<ExamMode, string> = {
  practice: 'Practice',
  mock: 'Mock exam',
};

/**
 * 卡片末尾那一句。两件按键表写不下、但确实会让人困惑的事：
 * 练习模式批改之后选项就锁了（selectChoice 的第一行），Mock 要交卷才批改；
 * 以及这张卡不暂停任何计时——Mock 的倒计时照走（弹层开着时计时器一行没动）。
 */
export const SHORTCUT_NOTE: Record<ExamMode, string> = {
  practice: 'Options lock once a question is marked. The timer keeps running while this card is open.',
  mock: 'Answers are marked when the exam ends. The countdown keeps running while this card is open.',
};
