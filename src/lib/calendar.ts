// 做题日历（Design §28，P12）：进度面板里那块 GitHub 式的格子图。
// 这里是它的全部口径，组件（components/progress/Calendar.tsx）只管画。
//
// 分天按**浏览器本地日期**，不按 UTC：本地 00:30 练的那一场算当天，不是前一天——
// 用户看的是自己日历上的「今天」。所有日期运算都走 `new Date(y, m, d)` 与 `setDate()`，
// 这两样是本地时的，跨夏令时与跨月跨年都不会多算或少算一天
// （把 86400000 加在时间戳上才会在夏令时那天错一小时，进而把一格挪到隔日）。
//
// 口径：
//   - 一天的「场次数」＝落在这一天的 SessionRecord 条数；「题数」＝这些场 `answered` 的和。
//     用 answered 不用 n：抽了 20 题只答了 6 题，日历该说 6 题。
//   - 强度 0 档＝一场没练；1–4 档按当天题数分（INTENSITY_STEPS）。
//   - **「练过的一天」＝当天答过题**（主控裁定 2026-11-19）：开了一场一题没答就退出去的日子，
//     格子是 0 档、画面上看不出来，所以不计入 activeDays / 当前连续 / 最长连续。
//     场次数照旧留着，悬停提示仍写「N 场 · 0 题」——开过这一场是事实，只是没练。
//   - 当前连续天数从今天往回数；今天还没练但昨天练了，就从昨天往回数、不清零——
//     白天还没开始练，不该先把人的连胜抹掉。
//   - 最长连续只在窗口内数（weeks 列 × 7 天）。
//   - 日期晚于今天的记录一概不算（主控裁定 2026-11-19）：设备时钟跑快、或导入了手改过的文件
//     会带来「明天」的场次，那些格子是占位格、画不出东西，算进去就成了「说练了 3 天、画面只有 1 格」。
//
// 两处会让数字偏小，界面上不解释（说了也无从补救）：
//   1. `records.s` 只留最近 MAX_SESSIONS = 200 场（lib/records.ts）。练得密的人，窗口左半段
//      可能已经被截掉了：那些天在格子上显示成没练，「最长连续」跟着偏小。
//   2. 连续天数被窗口夹住：真实连胜比窗口还长时，只报到窗口左端为止。
//   要治本得另存一份「按天聚合」的小表（不受 200 场截断影响），那是记录格式的改动，不在这一批里。
//
// Diagnostic 的场次**不在** `records.s` 里（lib/records.ts 的 recordDiagnostic 刻意不碰 q 与 s，
// 免得把对错泄出去），所以日历天然不含诊断——不需要在这里再加一层过滤。

import type { SessionRecord } from './records';

/** 桌面档的列数（周数）。一列一周，26 周≈半年 */
export const CALENDAR_WEEKS = 26;

/**
 * 列数按视口宽度分档：[上限, 列数]，宽度 < 上限取这一档。
 * 窄屏少显示几周，格子才不至于缩到看不清——列宽本身是 1fr（见 Progress.module.css），
 * 所以这张表只管「格子多大合适」，不负责防横向溢出，那件事由 1fr 从结构上保证。
 * 断点踩着面板自己的两档内边距（Progress.module.css 的 640 / 439）附近取整。
 */
export const WEEK_STEPS: readonly (readonly [number, number])[] = [
  [360, 14],
  [440, 17],
  [700, 21],
];

/** 四档强度的下界（当天题数）：1–9 为 1 档，10–19 为 2 档，20–39 为 3 档，≥ 40 为 4 档 */
export const INTENSITY_STEPS: readonly number[] = [10, 20, 40];

/** 月份标签至少要占这么多列才标：首尾那半截月份常常只有一两列，标了放不下 */
export const MONTH_LABEL_MIN_SPAN = 3;

export interface DayTally {
  sessions: number;
  questions: number;
}

export interface CalendarDay {
  /** 本地日期键 'YYYY-MM-DD' */
  key: string;
  /** 1–12 */
  month: number;
  sessions: number;
  /** 这一天作答的题数（各场 answered 之和） */
  questions: number;
  /** 0（没练）+ 1–4 四档 */
  level: number;
  today: boolean;
  /** 本周里还没到的那几天：画成占位格，不给提示 */
  future: boolean;
}

export interface MonthLabel {
  /** 从 0 数的列号 */
  column: number;
  /** 这个月占几列 */
  span: number;
  /** 1–12 */
  month: number;
}

export interface CalendarView {
  /** 实际画了几列（＝几周） */
  weeks: number;
  /** 列优先：一周一列、每列周一到周日自上而下。长度恒为 weeks × 7 */
  days: CalendarDay[];
  months: MonthLabel[];
  /** 窗口内练过的天数 */
  activeDays: number;
  current: number;
  longest: number;
}

export interface CalendarOptions {
  now?: number;
  weeks?: number;
}

/**
 * 本地日期键 'YYYY-MM-DD'。
 * 与 progress.ts 的 fmtDate 是同一种写法（测试逐个对拍过）；这里不 import 它，
 * 是为了让本模块零依赖、能单独加载。
 */
export function dayKey(date: Date | number): string {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 视口宽度 → 列数。量不到（服务端、坏值）按桌面档 */
export function weeksForWidth(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return CALENDAR_WEEKS;
  for (const [limit, weeks] of WEEK_STEPS) if (width < limit) return weeks;
  return CALENDAR_WEEKS;
}

/**
 * 按本地日期聚合场次。键是日期、值是场次数与题数。
 * `records.s` 是新场次在前，这里不在乎顺序（往 Map 里累加）；同一毫秒的两条就是两场。
 * 脏记录（导入文件里可能有：ts 不是有限数、answered 是负数或 NaN）跳过或按 0 记，
 * 不让整块日历崩在一条坏数据上。
 */
export function dayTallies(sessions: readonly SessionRecord[] | null | undefined): Map<string, DayTally> {
  const out = new Map<string, DayTally>();
  for (const session of sessions || []) {
    const ts = Number(session?.ts);
    // 要求有限正数：`Number(null)` 是 0、`Number('')` 也是 0，不挡住的话一条 ts 丢了的记录
    // 会变成 1970-01-01 那一格
    if (!Number.isFinite(ts) || ts <= 0) continue;
    const answered = Number(session?.answered);
    const questions = Number.isFinite(answered) && answered > 0 ? Math.floor(answered) : 0;
    const key = dayKey(ts);
    const previous = out.get(key);
    if (previous) {
      previous.sessions += 1;
      previous.questions += questions;
    } else {
      out.set(key, { sessions: 1, questions });
    }
  }
  return out;
}

/** 当天题数 → 0–4 档 */
export function intensity(questions: number): number {
  if (!Number.isFinite(questions) || questions <= 0) return 0;
  let level = 1;
  for (const step of INTENSITY_STEPS) if (questions >= step) level += 1;
  return level;
}

/**
 * 月份标签：一列的月份按它的周一算，连着同一个月的列并成一段。
 * 太窄的段落（首尾那半截）不标——「10 月 / Oct」放不进两列的宽度。
 */
export function monthLabels(days: readonly CalendarDay[], weeks: number): MonthLabel[] {
  const out: MonthLabel[] = [];
  for (let column = 0; column < weeks; column++) {
    const month = days[column * 7]?.month;
    if (!month) continue;
    const last = out[out.length - 1];
    if (last && last.month === month) last.span += 1;
    else out.push({ column, span: 1, month });
  }
  return out.filter((label) => label.span >= MONTH_LABEL_MIN_SPAN);
}

/**
 * 整块日历：窗口以**本周**（周一到周日）收尾，往前数 weeks 列。
 * 今天因此一定落在最后一列里；本周里晚于今天的那几格是 future（占位，不画强度）。
 */
export function calendarView(
  sessions: readonly SessionRecord[] | null | undefined,
  { now = Date.now(), weeks = CALENDAR_WEEKS }: CalendarOptions = {},
): CalendarView {
  const columns = Math.max(1, Math.floor(Number.isFinite(weeks) ? weeks : CALENDAR_WEEKS));
  const tallies = dayTallies(sessions);

  const today = new Date(Number.isFinite(now) ? now : Date.now());
  today.setHours(0, 0, 0, 0);
  const todayKey = dayKey(today);
  // 周一在上：getDay() 的 0 是周日，它是这一周的第 7 天、不是开头
  const weekday = (today.getDay() + 6) % 7;
  const first = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - weekday - (columns - 1) * 7,
  );

  // 「今天 / 以后」一律比**日期键**，不比时间戳：'YYYY-MM-DD' 补过零，按字典序排就是按日期排。
  // 比时间戳会在「夏令时于本地 00:00 切换」的时区出错（America/Havana、America/Santiago、
  // Africa/Cairo、Asia/Beirut，一年约 175 天）：那一天的本地 00:00 不存在，`new Date(y, m, d)`
  // 落到 01:00，此后 setDate(+1) 一路带着这个 01:00 走，与 today（00:00）比大小时今天那格
  // 会被判成 future——不着色、也没有提示。日期键不受时分影响（交叉审查实测）
  const days: CalendarDay[] = [];
  const cursor = new Date(first);
  let activeDays = 0;
  let run = 0;
  let longest = 0;
  for (let i = 0; i < columns * 7; i++) {
    const key = dayKey(cursor);
    const future = key > todayKey;
    // 日期晚于今天的记录一律不计（设备时钟跑快、或导入了手改过的文件）：那些格子是占位格，
    // 画不出任何东西，数字却会把它们算进去——「说练了 3 天、画面上只有 1 格」
    const tally = future ? undefined : tallies.get(key);
    const count = tally?.sessions ?? 0;
    const questions = tally?.questions ?? 0;
    // 「练过的一天」＝当天**答过题**。开了一场一题没答就退出去（或整场跳过统计），
    // 格子是 0 档、画面上看不出来，不该把连续天数接下去（主控裁定）。
    // 场次数仍然留在 sessions 里，悬停提示照旧写「N 场 · 0 题」
    const active = questions > 0;
    if (active) {
      activeDays += 1;
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
    days.push({
      key,
      month: cursor.getMonth() + 1,
      sessions: count,
      questions,
      level: intensity(questions),
      today: key === todayKey,
      future,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  // 当前连续：今天练了就从今天往回数，今天还没练就从昨天起（不清零）。
  // 判据与 activeDays / longest 同源——都看「当天答过题没有」，不看开过几场
  let at = days.findIndex((day) => day.today);
  if (at >= 0 && days[at].questions === 0) at -= 1;
  let current = 0;
  while (at >= 0 && days[at].questions > 0) {
    current += 1;
    at -= 1;
  }

  return { weeks: columns, days, months: monthLabels(days, columns), activeDays, current, longest };
}
