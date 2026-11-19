import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import ts from 'typescript';

import {
  CALENDAR_WEEKS,
  INTENSITY_STEPS,
  MONTH_LABEL_MIN_SPAN,
  calendarView,
  dayKey,
  dayTallies,
  intensity,
  monthLabels,
  weeksForWidth,
} from '../src/lib/calendar.ts';
import { fmtDate } from '../src/lib/progress.ts';
import { DICT } from '../src/lib/i18n.ts';
import {
  cascade,
  cmpSpec,
  compounds,
  declarations,
  evalLength,
  parseRules,
  specificity,
  stripComments,
} from './helpers/css-rules.mjs';
import { attrValue, calls, code, effects, jsxOpening } from './helpers/source.mjs';

// 做题日历（Design §28，P12）。这一组盯：
//   1. 口径（lib/calendar，纯函数）：按本地日期分天、强度分档、当前 / 最长连续、窗口与月份标签、坏输入
//   2. 组件（components/progress/Calendar.tsx）：整块一个 role="img"、格子不进 Tab 序、
//      悬停提示、今天的描边、空态的下一步、列数跟着视口走且监听收得回来
//   3. 版式与配色：一列一周 × 七行、列宽 1fr（横滚从结构上不可能）、五档单调加深、
//      0 与 1 档在三套主题下都分得开、淡入在减动效 / 光效关下静止
//   4. 字典两语言齐全、面板上的落点

const LIB = 'src/lib/calendar.ts';
const COMPONENT = 'src/components/progress/Calendar.tsx';
const CSS = 'src/components/progress/Progress.module.css';
const PANEL = 'src/components/progress/ProgressPanel.tsx';
const GLOBALS = 'src/app/globals.css';

/** 一场普通练习；answered 刻意与 n 不同——日历数的是作答数 */
const session = (ts, { n = 20, answered = n, right = 0, db = 'TMUA', mode = 'practice', sec = 600 } = {}) => ({
  ts,
  db,
  mode,
  n,
  right,
  answered,
  sec,
});

/** 本地时的某天某点（月份从 1 数） */
const at = (y, m, d, hh = 12, mm = 0) => new Date(y, m - 1, d, hh, mm).getTime();

/** 今天本地 12:00 往前推 n 天 */
function daysAgo(n, hour = 12) {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, hour).getTime();
}

// ---------------------------------------------------------------------------
// 1. 口径

test('a session is filed under the local calendar day it was sat, not the UTC one', () => {
  // 本地 00:30 的那一场算当天。UTC 分天会把东八区的这一场挪到前一天
  assert.equal(dayKey(at(2026, 10, 31, 0, 30)), '2026-10-31');
  assert.equal(dayKey(at(2026, 10, 31, 23, 59)), '2026-10-31');
  assert.equal(dayKey(at(2027, 1, 1, 0, 0)), '2027-01-01');
  // 月、日补零
  assert.equal(dayKey(at(2026, 3, 7, 9, 5)), '2026-03-07');
  // 与趋势图轴标（progress.fmtDate）同一种写法：两处必须逐字一致，否则同一天在两块上写法不同
  for (const stamp of [at(2026, 1, 1, 0, 1), at(2026, 6, 15, 12, 0), at(2026, 12, 31, 23, 30), Date.now()]) {
    assert.equal(dayKey(stamp), fmtDate(stamp), '日历的日期键与趋势图轴标必须同写法');
  }
  // Date 也收
  assert.equal(dayKey(new Date(at(2026, 10, 31, 0, 30))), '2026-10-31');
});

test('the day tally counts sessions and answered questions, and survives dirty records', () => {
  const tally = dayTallies([
    // 乱序（records.s 是新场次在前，这里故意再打乱一遍）
    session(at(2026, 10, 30, 9, 0), { n: 20, answered: 6 }),
    session(at(2026, 10, 31, 22, 0), { n: 10, answered: 10 }),
    session(at(2026, 10, 31, 1, 0), { n: 20, answered: 20 }),
    // 同一毫秒的两条就是两场，不去重
    session(at(2026, 10, 29, 8, 0), { n: 5, answered: 5 }),
    session(at(2026, 10, 29, 8, 0), { n: 5, answered: 5 }),
  ]);
  assert.deepEqual(tally.get('2026-10-31'), { sessions: 2, questions: 30 }, '一天两场，题数相加');
  assert.deepEqual(tally.get('2026-10-30'), { sessions: 1, questions: 6 }, '数的是 answered，不是 n');
  assert.deepEqual(tally.get('2026-10-29'), { sessions: 2, questions: 10 });
  assert.equal(tally.get('2026-10-28'), undefined);

  // 坏记录（导入文件里可能有）：ts 不是有限数的整条跳过，answered 坏值按 0 题但仍算一场
  const dirty = dayTallies([
    { ts: Number.NaN, db: 'TMUA', mode: 'practice', n: 1, right: 0, answered: 1, sec: 1 },
    { ts: null, db: 'TMUA', mode: 'practice', n: 1, right: 0, answered: 1, sec: 1 },
    session(at(2026, 10, 31, 9, 0), { answered: -4 }),
    session(at(2026, 10, 31, 10, 0), { answered: Number.NaN }),
    session(at(2026, 10, 31, 11, 0), { answered: 3.7 }),
  ]);
  assert.equal(dirty.size, 1, 'ts 坏掉的两条没有自己造出一天');
  assert.deepEqual(dirty.get('2026-10-31'), { sessions: 3, questions: 3 }, '负数 / NaN 按 0 题，小数向下取整');
  assert.equal(dayTallies(null).size, 0);
  assert.equal(dayTallies(undefined).size, 0);
  assert.equal(dayTallies([]).size, 0);
});

test('intensity has five steps, and the boundaries land where the thresholds say', () => {
  assert.deepEqual([...INTENSITY_STEPS], [10, 20, 40]);
  for (const [questions, level] of [
    [0, 0],
    [1, 1],
    [9, 1],
    [10, 2],
    [19, 2],
    [20, 3],
    [39, 3],
    [40, 4],
    [400, 4],
  ]) {
    assert.equal(intensity(questions), level, `${questions} 题应该是第 ${level} 档`);
  }
  // 0 档必须是「没练」专用：练了但一题没答（整场跳过）也只算有场次，强度仍是 0
  assert.equal(intensity(-1), 0);
  assert.equal(intensity(Number.NaN), 0);
});

test('the window is whole weeks ending with this one, Monday on top', () => {
  // 2026-10-31 是周六
  const now = at(2026, 10, 31, 15, 0);
  const view = calendarView([], { now, weeks: 4 });
  assert.equal(view.weeks, 4);
  assert.equal(view.days.length, 28, '列优先摊平，长度恒为 weeks × 7');

  // 每一列的第一格都是周一
  for (let column = 0; column < view.weeks; column++) {
    const monday = new Date(`${view.days[column * 7].key}T00:00:00`);
    assert.equal(monday.getDay(), 1, `第 ${column + 1} 列的第一格不是周一`);
  }
  // 列内逐日、列间接续：整个窗口是一串连续的日期，一天不多一天不少
  const keys = view.days.map((day) => day.key);
  assert.equal(new Set(keys).size, 28, '窗口里有重复的日期');
  for (let i = 1; i < keys.length; i++) {
    const previous = new Date(`${keys[i - 1]}T00:00:00`);
    previous.setDate(previous.getDate() + 1);
    assert.equal(dayKey(previous), keys[i], `${keys[i - 1]} 的下一格应该是它的次日`);
  }
  // 窗口以本周收尾：今天落在最后一列，周六之后的周日是 future
  assert.equal(keys[21], '2026-10-26', '最后一列的周一');
  assert.equal(keys[27], '2026-11-01', '最后一列的周日');
  const today = view.days.find((day) => day.today);
  assert.equal(today.key, '2026-10-31');
  assert.equal(view.days.filter((day) => day.today).length, 1, '只能有一格是今天');
  assert.deepEqual(
    view.days.filter((day) => day.future).map((day) => day.key),
    ['2026-11-01'],
    '本周里晚于今天的那几格是占位格',
  );

  // 周日那天打开站点：周日是这一周的最后一天，不是下一周的开头
  const sunday = calendarView([], { now: at(2026, 11, 1, 9, 0), weeks: 2 });
  assert.equal(sunday.days[sunday.days.length - 1].key, '2026-11-01');
  assert.equal(sunday.days[sunday.days.length - 1].today, true);
  assert.equal(sunday.days.filter((day) => day.future).length, 0);
  assert.equal(sunday.days[0].key, '2026-10-19', '周日那天往前数两周，第一格仍是周一');
});

/** 在指定时区里跑一段脚本（Windows 上 node 不认启动时继承的 TZ，只认运行中赋值） */
function inTimeZone(tz, body) {
  const url = pathToFileURL(path.resolve('src/lib/calendar.ts')).href;
  const script = `process.env.TZ = ${JSON.stringify(tz)};
const { calendarView, dayKey } = await import(${JSON.stringify(url)});
${body}`;
  const run = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--input-type=module', '-e', script],
    { encoding: 'utf8' },
  );
  assert.equal(run.status, 0, `${tz} 子进程挂了：${run.stderr}`);
  const line = run.stdout.trim().split(/\r?\n/).pop();
  return JSON.parse(line);
}

test('today is never mistaken for a future cell, not even where DST skips local midnight', () => {
  // 夏令时在本地 00:00 切换的时区：那一天的 00:00 不存在，`new Date(y, m, d)` 落到 01:00。
  // 原先 future 比的是时间戳，`setDate(+1)` 带着这个 01:00 一路走下去，今天那格被判成 future
  for (const tz of ['America/Havana', 'America/Santiago', 'Africa/Cairo', 'Asia/Beirut']) {
    const out = inTimeZone(
      tz,
      `const skipped = [];
for (let m = 0; m < 12; m++) {
  for (let d = 1; d <= 31; d++) {
    const probe = new Date(2026, m, d, 0, 0, 0);
    if (probe.getMonth() === m && probe.getDate() === d && probe.getHours() !== 0) skipped.push([m, d]);
  }
}
const bad = [];
let checked = 0;
for (const [m, d] of skipped) {
  // 跳变当天，以及它之后的几天（游标一旦漂了，这一周剩下的格子都跟着漂）
  for (const offset of [0, 1, 2, 3]) {
    const now = new Date(2026, m, d + offset, 10, 30).getTime();
    const view = calendarView([], { now, weeks: 4 });
    const todays = view.days.filter((day) => day.today);
    const at = view.days.findIndex((day) => day.today);
    checked++;
    if (todays.length !== 1) bad.push(['今天不止一格或一格也没有', m, d, offset, todays.length]);
    else if (todays[0].key !== dayKey(now)) bad.push(['今天那格的日期不对', m, d, offset, todays[0].key, dayKey(now)]);
    else if (todays[0].future) bad.push(['今天被判成了 future', m, d, offset, todays[0].key]);
    if (view.days.some((day) => day.today && day.future)) bad.push(['既是今天又是 future', m, d, offset]);
    if (view.days.some((day, i) => day.future && i <= at)) bad.push(['future 出现在今天之前', m, d, offset]);
    if (view.days.some((day, i) => !day.future && i > at)) bad.push(['今天之后有格子没被标成 future', m, d, offset]);
  }
}
console.log(JSON.stringify({ skipped: skipped.length, checked, bad }));`,
    );
    assert.ok(out.skipped > 0, `${tz} 这一年里没有「本地 00:00 不存在」的日子，这条测试会是空跑`);
    assert.deepEqual(out.bad, [], `${tz}：${JSON.stringify(out.bad)}`);
    assert.ok(out.checked >= 4, `${tz} 只验了 ${out.checked} 次`);
  }
});

test('today and future are mutually exclusive and future never reaches back, in any week of the year', () => {
  // 不依赖时区的不变量：本机时区里逐日走一年，today 恰好一格、future 只在它之后、
  // 非 future 的格子日期不晚于今天
  const bad = [];
  for (let offset = 0; offset < 370; offset += 1) {
    const now = new Date(2026, 0, 1 + offset, 9, 15).getTime();
    const view = calendarView([], { now, weeks: 3 });
    const at = view.days.findIndex((day) => day.today);
    const todayKey = dayKey(now);
    if (view.days.filter((day) => day.today).length !== 1) bad.push(['今天不止一格', offset]);
    if (view.days[at]?.key !== todayKey) bad.push(['今天那格的日期不对', offset, view.days[at]?.key, todayKey]);
    if (view.days[at]?.future) bad.push(['今天被判成 future', offset]);
    if (view.days.some((day, i) => day.future !== i > at)) bad.push(['future 与下标对不上', offset]);
    if (view.days.some((day) => !day.future && day.key > todayKey)) bad.push(['非 future 的格子晚于今天', offset]);
  }
  assert.deepEqual(bad, [], JSON.stringify(bad.slice(0, 5)));
});

test('the current streak survives a day you have not practised yet, but not two', () => {
  const now = at(2026, 10, 31, 15, 0);
  const on = (...offsets) => offsets.map((d) => session(at(2026, 10, 31 - d, 10, 0), { answered: 12 }));

  // 今天练了：从今天往回数
  assert.equal(calendarView(on(0, 1, 2), { now, weeks: 8 }).current, 3);
  // 今天还没练、昨天练了：照数，不清零（白天还没开始练，不该先把连胜抹掉）
  assert.equal(calendarView(on(1, 2, 3), { now, weeks: 8 }).current, 3);
  // 昨天也没练：断了
  assert.equal(calendarView(on(2, 3, 4), { now, weeks: 8 }).current, 0);
  // 只有今天 / 只有昨天
  assert.equal(calendarView(on(0), { now, weeks: 8 }).current, 1);
  assert.equal(calendarView(on(1), { now, weeks: 8 }).current, 1);
  // 一场都没有
  assert.equal(calendarView([], { now, weeks: 8 }).current, 0);
  // 当天多场只算一天
  assert.equal(
    calendarView([...on(0), ...on(0), ...on(1)], { now, weeks: 8 }).current,
    2,
    '连续天数数的是天，不是场次',
  );
});

test('the longest streak is measured inside the window, and the source owns up to what truncates it', () => {
  const now = at(2026, 10, 31, 15, 0);
  const on = (...offsets) => offsets.map((d) => session(at(2026, 10, 31 - d, 10, 0), { answered: 12 }));

  const view = calendarView(on(0, 1, 10, 11, 12, 13, 20), { now, weeks: 8 });
  assert.equal(view.longest, 4, '窗口内最长的那一段');
  assert.equal(view.current, 2);
  assert.equal(view.activeDays, 7);

  // 窗口外的长连胜不算进来：往前 7 周（49 天）之外的那一串看不见
  const outside = calendarView(
    [...on(0), ...Array.from({ length: 10 }, (_, i) => session(at(2026, 10, 31 - 60 - i, 10, 0), { answered: 12 }))],
    { now, weeks: 4 },
  );
  assert.equal(outside.longest, 1, '窗口外的连胜不该冒出来');
  assert.equal(outside.activeDays, 1);

  // 两处会让这个数偏小，注释里必须写明（界面上不解释）
  const lib = fs.readFileSync(LIB, 'utf8');
  assert.match(lib, /MAX_SESSIONS/, '200 场截断会让「最长连续」偏小，源码里要说清楚');
  assert.match(lib, /偏小/);
});

test('a day whose sessions answered nothing does not count as a day practised', () => {
  // 开了一场一题没答就退出去：格子是 0 档、画面上看不出来，连续天数不该被它接下去。
  // 场次数仍要留着——开过这一场是事实，悬停提示照旧写「N 场 · 0 题」
  const now = at(2026, 10, 28, 15, 0);
  const blank = session(at(2026, 10, 27, 10, 0), { n: 20, answered: 0 });
  const real = (offset, answered = 12) =>
    session(at(2026, 10, 28 - offset, 10, 0), { answered });

  const view = calendarView([real(0), blank, real(2), real(3)], { now, weeks: 4 });
  const day = (key) => view.days.find((d) => d.key === key);
  assert.equal(day('2026-10-27').sessions, 1, '场次照记');
  assert.equal(day('2026-10-27').questions, 0);
  assert.equal(day('2026-10-27').level, 0, '0 题就是 0 档');
  assert.equal(view.activeDays, 3, '那一天不算练过');
  assert.equal(view.current, 1, '连续到今天为止——昨天没答题，断了');
  assert.equal(view.longest, 2, '最长的是前天与大前天那两天');

  // 整份记录都是 0 题：一天也没练过
  const nothing = calendarView([blank, session(at(2026, 10, 26, 9, 0), { answered: 0 })], {
    now,
    weeks: 4,
  });
  assert.equal(nothing.activeDays, 0);
  assert.equal(nothing.current, 0);
  assert.equal(nothing.longest, 0);
  assert.equal(nothing.days.filter((d) => d.sessions > 0).length, 2, '场次还在，只是不算练过');

  // 三个数与画面同源：着色的格子数恰好等于 activeDays
  assert.equal(view.days.filter((d) => d.level > 0).length, view.activeDays);
});

test('records dated after today are left out of the numbers, not just out of the picture', () => {
  // 时钟跑快的设备、或手改过的导入文件会带来「明天」的场次。那些格子是占位格、画不出东西，
  // 数字要是把它们算进去，就成了「说练了 3 天、画面上只有 1 格」
  const now = at(2026, 10, 28, 15, 0); // 周三
  const ahead = [
    session(at(2026, 10, 28, 10, 0), { answered: 12 }), // 今天，算
    session(at(2026, 10, 29, 10, 0), { answered: 12 }), // 明天，不算
    session(at(2026, 10, 30, 10, 0), { answered: 12 }), // 后天，不算
    session(at(2026, 11, 20, 10, 0), { answered: 12 }), // 窗口之外的将来，本来就看不见
  ];
  const view = calendarView(ahead, { now, weeks: 4 });
  assert.equal(view.activeDays, 1, '只有今天那一天算数');
  assert.equal(view.current, 1);
  assert.equal(view.longest, 1, '明天后天不许把连续数接长');

  const future = view.days.filter((day) => day.future);
  assert.ok(future.length >= 2, '这一周今天之后还有格子');
  for (const day of future) {
    assert.equal(day.sessions, 0, `${day.key} 这格是占位格，不该报出场次`);
    assert.equal(day.questions, 0);
    assert.equal(day.level, 0);
  }
  // 画面与数字对得上：着色的格子数恰好等于 activeDays
  assert.equal(view.days.filter((day) => day.level > 0).length, view.activeDays);
});

test('empty records draw an empty half year instead of NaN', () => {
  const view = calendarView([], { now: at(2026, 10, 31, 15, 0) });
  assert.equal(view.weeks, CALENDAR_WEEKS);
  assert.equal(view.days.length, CALENDAR_WEEKS * 7);
  assert.equal(view.activeDays, 0);
  assert.equal(view.current, 0);
  assert.equal(view.longest, 0);
  for (const day of view.days) {
    assert.equal(day.sessions, 0);
    assert.equal(day.questions, 0);
    assert.equal(day.level, 0);
    assert.match(day.key, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(day.month >= 1 && day.month <= 12);
  }
  // null / undefined 也不炸
  assert.equal(calendarView(null).days.length, CALENDAR_WEEKS * 7);
  assert.equal(calendarView(undefined).activeDays, 0);
});

test('the grid crosses a month and a year boundary without losing a day', () => {
  // 2027-01-05（周二）往前 6 周：跨年、跨月
  const view = calendarView(
    [
      session(at(2026, 12, 31, 20, 0), { answered: 20 }),
      session(at(2027, 1, 1, 10, 0), { answered: 20 }),
    ],
    { now: at(2027, 1, 5, 10, 0), weeks: 6 },
  );
  const keys = view.days.map((day) => day.key);
  assert.ok(keys.includes('2026-12-31') && keys.includes('2027-01-01'));
  assert.equal(view.current, 0, '1 月 5 日练了没？没有，1 月 4 日也没有，所以断了');
  assert.equal(view.longest, 2, '跨年的那两天是连着的');
  // 月份字段跟着实际月份走
  assert.equal(view.days[keys.indexOf('2026-12-31')].month, 12);
  assert.equal(view.days[keys.indexOf('2027-01-01')].month, 1);
  // 42 天一天不差
  assert.equal(keys.length, 42);
  assert.equal(new Set(keys).size, 42);
});

test('month labels merge consecutive columns and skip the stubs that cannot hold a word', () => {
  assert.equal(MONTH_LABEL_MIN_SPAN, 3);
  const view = calendarView([], { now: at(2026, 10, 31, 15, 0), weeks: CALENDAR_WEEKS });
  const labels = view.months;
  assert.ok(labels.length >= 4, `26 周该标出好几个月份，只有 ${labels.length} 个`);
  for (const label of labels) {
    assert.ok(label.span >= MONTH_LABEL_MIN_SPAN, '太窄的段落不该标');
    assert.ok(label.column >= 0 && label.column + label.span <= view.weeks, '标签不许探出列数');
    assert.ok(label.month >= 1 && label.month <= 12);
  }
  // 段落之间不重叠、按列号递增
  for (let i = 1; i < labels.length; i++) {
    assert.ok(labels[i].column >= labels[i - 1].column + labels[i - 1].span, '两段标签压在一起了');
    assert.notEqual(labels[i].month, labels[i - 1].month, '同一个月该并成一段');
  }
  // 一列的月份按它的周一算；连着的同月并成一段，不足 3 列的丢掉
  const fake = (months) => months.flatMap((month) => Array.from({ length: 7 }, () => ({ month })));
  assert.deepEqual(monthLabels(fake([9, 10, 10, 10, 11, 11, 11, 11]), 8), [
    { column: 1, span: 3, month: 10 },
    { column: 4, span: 4, month: 11 },
  ]);
  assert.deepEqual(monthLabels([], 0), []);
});

test('the week count drops on narrow viewports, and a bad one falls back to the desktop column count', () => {
  assert.equal(CALENDAR_WEEKS, 26);
  for (const [width, weeks] of [
    [1280, 26],
    [700, 26],
    [699, 21],
    [640, 21],
    [440, 21],
    [439, 17],
    [375, 17],
    [360, 17],
    [359, 14],
    [320, 14],
  ]) {
    assert.equal(weeksForWidth(width), weeks, `${width}px 宽该画 ${weeks} 周`);
  }
  // 量不到就按桌面档（服务端渲染、怪浏览器）
  for (const junk of [0, -1, Number.NaN, Infinity, undefined, null]) {
    assert.equal(weeksForWidth(junk), CALENDAR_WEEKS, `${junk} 应回落到桌面档`);
  }
  // 列数本身也夹住：0 / 负数 / 坏值都不许产出空网格或 NaN
  assert.equal(calendarView([], { weeks: 0 }).days.length, 7);
  assert.equal(calendarView([], { weeks: -5 }).days.length, 7);
  assert.equal(calendarView([], { weeks: Number.NaN }).days.length, CALENDAR_WEEKS * 7);
  assert.equal(calendarView([], { weeks: 3.7 }).weeks, 3, '列数取整');
});

// ---------------------------------------------------------------------------
// 2. 组件

/** CSS Module 的类名表：从真的样式表里取，于是 `styles.calLv0` 在测试里也同样不存在 */
function cssClassNames(file) {
  const names = {};
  for (const m of stripComments(fs.readFileSync(file, 'utf8')).matchAll(/\.([A-Za-z][\w-]*)/g)) {
    names[m[1]] = m[1];
  }
  return names;
}

const STYLES = cssClassNames(CSS);

/**
 * 把 Calendar.tsx 整份去类型跑起来：react 的钩子换成可控的替身、
 * jsx 运行时只留下 { type, props }、lib/calendar 用真的、字典用真的
 */
function loadCalendar({ lang = 'zh', weeks } = {}) {
  const js = ts.transpileModule(fs.readFileSync(COMPONENT, 'utf8'), {
    fileName: COMPONENT,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const sets = [];
  const pending = [];
  const hooks = {
    useState: (initial) => [
      weeks === undefined ? (typeof initial === 'function' ? initial() : initial) : weeks,
      (value) => sets.push(value),
    ],
    useEffect: (fn, deps) => pending.push({ fn, deps }),
    useMemo: (fn) => fn(),
  };
  const modules = {
    react: hooks,
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    '@/lib/calendar': calendarModule,
    '@/lib/LangContext': { useLang: () => ({ t: DICT[lang], lang }) },
    './Progress.module.css': { __esModule: true, default: STYLES },
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', js)(
    (name) => {
      assert.ok(name in modules, `${COMPONENT} 引了测试没准备的模块 ${name}`);
      return modules[name];
    },
    module,
    module.exports,
  );
  return { Calendar: module.exports.default, sets, pending };
}

const calendarModule = await import('../src/lib/calendar.ts');

function walk(node, pick, out = []) {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, pick, out);
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  if (pick(node)) out.push(node);
  walk(node.props?.children, pick, out);
  return out;
}
const byClass = (tree, cls) =>
  walk(tree, (n) => String(n.props?.className ?? '').split(/\s+/).includes(cls));
/** 只数格子。图例的色块也挂 .calDay（长相同源），所以查格子必须限定在网格里面 */
const gridCells = (tree) => {
  const [grid] = byClass(tree, 'calGrid');
  return grid ? byClass(grid, 'calDay') : [];
};
const textOf = (node) =>
  Array.isArray(node)
    ? node.map(textOf).join('')
    : node && typeof node === 'object'
      ? textOf(node.props?.children)
      : node == null || node === false
        ? ''
        : String(node);

/**
 * 渲染一次：sessions 直接喂真的 lib，所以树里的格子就是真算出来的那一批。
 * 给了 innerWidth 就在这一次渲染期间装一个假的 window——列数的惰性初值要读它
 */
function render({ sessions = [], onStart = () => {}, lang = 'zh', weeks, innerWidth } = {}) {
  const loaded = loadCalendar({ lang, weeks });
  const had = 'window' in globalThis;
  if (innerWidth !== undefined) {
    globalThis.window = { innerWidth, addEventListener() {}, removeEventListener() {} };
  }
  try {
    return { ...loaded, tree: loaded.Calendar({ sessions, onStart }) };
  } finally {
    if (innerWidth !== undefined && !had) delete globalThis.window;
  }
}

test('the calendar is one image with a summary label, not 182 tab stops', () => {
  const sessions = [session(daysAgo(0), { answered: 7 }), session(daysAgo(1), { answered: 25 })];
  const { tree } = render({ sessions });

  const [block] = byClass(tree, 'cal');
  assert.ok(block, '整块日历不见了');
  assert.equal(block.props.role, 'img', '整块一个 role="img"');

  // aria-label 概括：近 N 周练了 M 天。连续天数归旁边那行可见文字，读屏不该听两遍
  const view = calendarView(sessions, { weeks: CALENDAR_WEEKS });
  assert.equal(block.props['aria-label'], DICT.zh.progress.calendarAria(view.weeks, view.activeDays));
  assert.match(block.props['aria-label'], /近 26 周/);
  const streak = DICT.zh.progress.calendarStreak(view.current, view.longest);
  assert.equal(textOf(byClass(tree, 'sectionSub')), streak, '连续天数得有一处可见的出口');
  for (const word of ['连续', '最长']) {
    assert.equal(
      block.props['aria-label'].includes(word),
      false,
      `概括里不该再出现「${word}」：旁边那行已经说了`,
    );
  }

  // 格子：一天一格，全是不可聚焦的 span，没有 tabIndex、没有点击
  const cells = gridCells(tree);
  assert.equal(cells.length, CALENDAR_WEEKS * 7, '26 × 7 格');
  for (const cell of cells) {
    assert.equal(cell.type, 'span');
    assert.equal(cell.props.tabIndex, undefined, '格子不该进 Tab 序');
    assert.equal(cell.props.onClick, undefined);
    assert.equal(cell.props.role, undefined);
    assert.equal(cell.props['aria-label'], undefined, 'role="img" 的子树里 aria-label 读不到，别白写');
  }
  assert.equal(walk(tree, (n) => n.type === 'button').length, 0, '有记录时这一块里没有按钮');

  // 列数经自定义属性交给 CSS，组件不自己拼模板
  assert.equal(block.props.style['--cal-weeks'], CALENDAR_WEEKS);

  // 标题与连续天数那行
  const [title] = walk(tree, (n) => n.type === 'h3');
  assert.equal(textOf(title), DICT.zh.progress.calendarTitle);
  assert.equal(
    textOf(byClass(tree, 'sectionSub')),
    DICT.zh.progress.calendarStreak(view.current, view.longest),
  );

  // 月份标签贴着自己那几列，不重叠
  const months = byClass(tree, 'calMonth');
  assert.equal(months.length, view.months.length);
  for (const [i, label] of months.entries()) {
    assert.equal(label.props.style.gridColumn, `${view.months[i].column + 1} / span ${view.months[i].span}`);
    assert.equal(textOf(label), DICT.zh.progress.calendarMonth(view.months[i].month));
  }
});

test('every past cell carries its date, session count and question count on hover', () => {
  const sessions = [
    session(daysAgo(0), { n: 20, answered: 7 }),
    session(daysAgo(0), { n: 20, answered: 13 }),
    session(daysAgo(3), { n: 40, answered: 40 }),
  ];
  const { tree } = render({ sessions });
  const view = calendarView(sessions, { weeks: CALENDAR_WEEKS });
  const cells = gridCells(tree);
  const titles = cells.map((cell) => cell.props.title);

  // 练过的那几天：日期 · 场次 · 题数
  const todayKey = dayKey(Date.now());
  assert.equal(
    titles.filter((title) => title === DICT.zh.progress.calendarDay(todayKey, 2, 20)).length,
    1,
    '今天两场共 20 题，提示里要原样写出来',
  );
  assert.equal(
    titles.filter((title) => title === DICT.zh.progress.calendarDay(dayKey(daysAgo(3)), 1, 40)).length,
    1,
  );
  // 没练的那些天也给日期（鼠标扫过能认出是哪天）
  assert.ok(titles.includes(DICT.zh.progress.calendarDayNone(dayKey(daysAgo(1)))));
  // 占位格不给提示
  const future = view.days.filter((day) => day.future).length;
  assert.equal(
    titles.filter((title) => title === undefined).length,
    future,
    '本周还没到的那几格不该有提示',
  );
  assert.equal(byClass(tree, 'calFuture').length, future);

  // 强度分档真的用上了：今天 20 题是第 3 档、三天前 40 题是第 4 档
  // （只数格子——图例里也有这几个类）
  const withLevel = (level) =>
    cells.filter((cell) => String(cell.props.className).split(/\s+/).includes(STYLES[`calLv${level}`])).length;
  assert.equal(withLevel(3), 1);
  assert.equal(withLevel(4), 1);
  assert.equal(withLevel(1) + withLevel(2), 0, '这两场之外没有别的强度格');
  // 0 档没有自己的类（就是格子本来的样子）
  assert.equal('calLv0' in STYLES, false, '0 档不该另起一个类');
  const plain = cells.filter((cell) => cell.props.className === STYLES.calDay);
  assert.ok(plain.length > 100, '没练的那些天就该是光秃秃的底格');
});

test('today is outlined, and the rest of this week is left blank', () => {
  const { tree } = render({ sessions: [session(daysAgo(0), { answered: 5 })] });
  const cells = gridCells(tree);
  const today = byClass(tree, 'calToday');
  assert.equal(today.length, 1, '只能有一格描边');
  const atToday = cells.findIndex((cell) => cell === today[0]);
  // 今天之后的格子全是占位格，之前的一格都不是
  for (const [i, cell] of cells.entries()) {
    const isFuture = String(cell.props.className).split(/\s+/).includes(STYLES.calFuture);
    assert.equal(isFuture, i > atToday, `第 ${i} 格的占位态不对`);
  }
  // 今天既描边又带自己的强度档（两件事不互相顶掉）
  assert.deepEqual(String(today[0].props.className).split(/\s+/).sort(), [
    STYLES.calDay,
    STYLES.calLv1,
    STYLES.calToday,
  ].sort());
});

test('the empty state still draws the grid, says what to do and offers the next step', () => {
  let started = 0;
  const { tree } = render({ sessions: [], onStart: () => started++ });

  // 空格子照画
  assert.equal(gridCells(tree).length, CALENDAR_WEEKS * 7);
  // 概括换成「还没有练习记录」，别念一串 0
  const [block] = byClass(tree, 'cal');
  assert.equal(block.props['aria-label'], DICT.zh.progress.calendarAriaEmpty(CALENDAR_WEEKS));
  // 连续天数那行与图例收起来：0 天 / 色阶在这时候没有信息量
  assert.equal(byClass(tree, 'sectionSub').length, 0);
  assert.equal(byClass(tree, 'calLegend').length, 0);
  // 一句引导 + 一个下一步（§17-B4）
  assert.equal(textOf(byClass(tree, 'empty')), DICT.zh.progress.calendarEmpty);
  const [button] = walk(tree, (n) => n.type === 'button');
  assert.ok(button, '空态没有下一步按钮');
  assert.equal(button.props.type, 'button');
  assert.equal(textOf(button), DICT.zh.progress.calendarStart);
  button.props.onClick();
  assert.equal(started, 1, '按钮要真的接上回大厅那条路');

  // 有记录时反过来：图例在、空态文案与按钮都不在
  const filled = render({ sessions: [session(daysAgo(2), { answered: 12 })] }).tree;
  assert.equal(byClass(filled, 'calLegend').length, 1);
  assert.equal(byClass(filled, 'empty').length, 0);
  assert.equal(walk(filled, (n) => n.type === 'button').length, 0);
  // 图例的色块用的就是四档那几个类（另立一套颜色就会和格子对不上）
  const keys = byClass(filled, 'calKey');
  assert.equal(keys.length, 5);
  for (const level of [1, 2, 3, 4]) {
    assert.ok(
      keys.some((k) => String(k.props.className).split(/\s+/).includes(STYLES[`calLv${level}`])),
      `图例缺了第 ${level} 档`,
    );
  }
  assert.equal(byClass(filled, 'calLegend')[0].props['aria-hidden'], 'true', '图例纯视觉，读屏走 aria-label');
});

test('the column count follows the viewport, and the listener is taken back down', () => {
  const { pending, sets } = render({ sessions: [] });
  assert.equal(pending.length, 1, '只该挂一个 effect');
  assert.deepEqual(pending[0].deps, [], '挂一次就够，不跟着别的状态重挂');

  const added = [];
  const removed = [];
  globalThis.window = {
    innerWidth: 320,
    addEventListener: (type, fn) => added.push([type, fn]),
    removeEventListener: (type, fn) => removed.push([type, fn]),
  };
  try {
    const cleanup = pending[0].fn();
    // 挂上就先量一次（首帧的桌面档未必对）
    assert.deepEqual(sets, [14], '320px 宽该收到 14 周');
    assert.deepEqual(added.map(([type]) => type), ['resize']);
    globalThis.window.innerWidth = 1280;
    added[0][1]();
    assert.deepEqual(sets, [14, CALENDAR_WEEKS], 'resize 之后重新分档');
    cleanup();
    assert.deepEqual(removed, added, '卸载时监听要收回去，一个不剩');
  } finally {
    delete globalThis.window;
  }

  // 列数是真的喂给了 CSS：换一档，自定义属性与格子数跟着变
  const narrow = render({ sessions: [], weeks: 14 });
  assert.equal(byClass(narrow.tree, 'cal')[0].props.style['--cal-weeks'], 14);
  assert.equal(gridCells(narrow.tree).length, 14 * 7);
  assert.match(byClass(narrow.tree, 'cal')[0].props['aria-label'], /近 14 周/);
});

test('the first frame already draws the right number of columns, with no corrective re-render', () => {
  const source = code(fs.readFileSync(COMPONENT, 'utf8'));
  // 列数的初值必须是惰性函数，而且就是按视口算的那一个
  const [state] = calls(source, 'useState');
  assert.ok(state, '组件里没有 useState');
  assert.match(state.args, /^\(\) =>/, '列数的初值要惰性算，不能写成一个常量');
  assert.match(state.args, /weeksForWidth\(/, '第一帧就该按视口分档');
  assert.match(state.args, /typeof window === 'undefined'/, '服务端拿不到 window 时要有退路');

  // 行为：第一帧的列数就是对的，且这一帧没有任何 setState（靠 effect 纠正就会跳一下）
  for (const [innerWidth, columns] of [
    [320, 14],
    [375, 17],
    [439, 17],
    [1280, CALENDAR_WEEKS],
  ]) {
    const { tree, sets } = render({ sessions: [], innerWidth });
    assert.equal(
      byClass(tree, 'cal')[0].props.style['--cal-weeks'],
      columns,
      `${innerWidth}px 的第一帧画了错的列数`,
    );
    assert.equal(gridCells(tree).length, columns * 7);
    assert.deepEqual(sets, [], `${innerWidth}px：第一帧不该再靠 setState 把列数改回来`);
  }

  // 拿不到 window（服务端 / 预渲染）按桌面档，不炸
  const ssr = render({ sessions: [] });
  assert.equal(byClass(ssr.tree, 'cal')[0].props.style['--cal-weeks'], CALENDAR_WEEKS);
  assert.deepEqual(ssr.sets, []);
});

test('the calendar component paints with theme tokens only and keeps the panel disciplines', () => {
  const source = fs.readFileSync(COMPONENT, 'utf8');
  // 一个字面色都不许有（三套主题全靠 token 跟）
  assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}\b/);
  // 不做布局测量：读的是视口宽度，不碰元素尺寸（那会强制回流）
  assert.doesNotMatch(source, /getBoundingClientRect|offsetWidth|clientWidth|ResizeObserver/);
  // 列数这件事只有一个真源：组件给 --cal-weeks，模板写在 CSS 里
  assert.doesNotMatch(code(source), /gridTemplateColumns/);
  // 不引运行时依赖；悬停提示走原生 title
  const imports = code(source).match(/import [^;]*;/g) || [];
  for (const line of imports) {
    assert.match(line, /from '(react|@\/lib\/[\w]+|\.\/[\w.]+)'/, `多出一个依赖：${line}`);
  }
  assert.match(code(source), /title=/);
});

// ---------------------------------------------------------------------------
// 3. 版式与配色

test('the grid cannot overflow a phone: one column per week, seven rows, fluid columns', () => {
  const css = fs.readFileSync(CSS, 'utf8');
  const grid = cascade(css, '.calGrid');
  const months = cascade(css, '.calMonths');

  // 列是周、行是星期几（周一在上由 lib 的排序保证），列优先铺
  assert.equal(grid['grid-auto-flow'], 'column');
  assert.equal(grid['grid-template-rows'], 'repeat(7, auto)');
  // 列宽 minmax(0, 1fr)：几列都填不出容器，横向滚动从结构上不可能
  assert.equal(grid['grid-template-columns'], 'repeat(var(--cal-weeks), minmax(0, 1fr))');
  assert.equal(months['grid-template-columns'], grid['grid-template-columns'], '月份行要和格子行同一套列');
  assert.doesNotMatch(css, /\.cal\w*\s*\{[^}]*overflow-x: auto/s, '日历不靠横滚兜底');

  // 格子是正方形、不设最小宽度（设了就会在 320 下顶出容器）
  const day = cascade(css, '.calDay');
  assert.equal(day['aspect-ratio'], '1');
  assert.equal(day['min-width'], undefined);
  assert.equal(day['box-sizing'], 'border-box', '1px 边框不许把格子撑大');

  // 整块只收一个上限，桌面上格子不至于大得像按钮
  const cal = cascade(css, '.cal');
  const env = { '--cal-weeks': cal['--cal-weeks'] ?? 26, '--cal-cell-max': cal['--cal-cell-max'], '--cal-gap': cal['--cal-gap'] };
  const width = evalLength(cal['max-width'], { ...env, '--cal-weeks': 26 });
  assert.ok(width > 300 && width < 520, `26 周的上限算出来是 ${width}px，不像一块格子图`);
  // 窄屏档也算得出来，且比 320 宽的面板内容区（≈259px）窄
  const narrow = evalLength(cal['max-width'], { ...env, '--cal-weeks': 14 });
  assert.ok(narrow < 259, `14 周占 ${narrow}px，320 宽的面板放不下`);
});

/** 颜色求值：#rrggbb、var()（按主题 token 展开）、color-mix(in srgb, A p%, B) */
function rgb(value, env, depth = 0) {
  let v = String(value ?? '').trim();
  for (let i = 0; i < 5 && /var\(/.test(v); i++) {
    v = v.replace(/var\((--[\w-]+)\)/g, (_, name) => {
      assert.ok(name in env, `token ${name} 没定义`);
      return env[name];
    });
  }
  const mix = v.match(/^color-mix\(in srgb,\s*(.+?)\s+(\d+(?:\.\d+)?)%,\s*(.+)\)$/);
  if (mix) {
    assert.ok(depth < 4, `color-mix 套太深：${value}`);
    const [a, b] = [rgb(mix[1], env, depth + 1), rgb(mix[3], env, depth + 1)];
    const p = Number(mix[2]) / 100;
    return a.map((channel, i) => channel * p + b[i] * (1 - p));
  }
  const hex = v.match(/^#([0-9a-f]{6})$/i);
  assert.ok(hex, `认不出的颜色：${value} → ${v}`);
  return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
}
function luminance(c) {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** 三套主题的 token（globals.css 先剥掉 @import：parseRules 不认无块的 @ 语句） */
function themeTokens(theme) {
  const globals = fs.readFileSync(GLOBALS, 'utf8').replace(/@import[^;]*;/g, '');
  const base = cascade(globals, ':root');
  assert.ok(base['--surface-alt'] && base['--accent'], '浅色主题的 token 没读出来');
  return theme === 'light' ? base : { ...base, ...cascade(globals, `:root[data-theme="${theme}"]`) };
}

test('the five levels deepen monotonically and level 1 separates from level 0 in all three themes', () => {
  const css = fs.readFileSync(CSS, 'utf8');
  const fills = [
    cascade(css, '.calDay').background,
    ...[1, 2, 3, 4].map((level) => cascade(css, `.calLv${level}`).background),
  ];
  const borders = [
    cascade(css, '.calDay')['border-left-color'] ?? 'var(--border)',
    ...[1, 2, 3, 4].map((level) => cascade(css, `.calLv${level}`)['border-color']),
  ];
  assert.equal(fills[0], 'var(--surface-alt)', '0 档就是格子本来的底色');
  assert.equal(fills[4], 'var(--accent)', '满档是整块区色');
  for (const level of [1, 2, 3]) {
    assert.match(fills[level], /^color-mix\(in srgb, var\(--accent\) \d+%, var\(--surface-alt\)\)$/);
    assert.match(borders[level], /^color-mix\(in srgb, var\(--accent\) \d+%, var\(--border\)\)$/);
  }
  // 兑进去的比例逐档递增（中间某一档反而更淡就读不出强度）
  const pct = (value) => Number(value.match(/var\(--accent\) (\d+(?:\.\d+)?)%/)[1]);
  for (const level of [2, 3]) {
    assert.ok(pct(fills[level]) > pct(fills[level - 1]), `第 ${level} 档底色不比上一档深`);
    assert.ok(pct(borders[level]) > pct(borders[level - 1]), `第 ${level} 档边框不比上一档深`);
  }

  const figures = [];
  for (const theme of ['light', 'dark', 'sepia']) {
    const env = themeTokens(theme);
    const shades = fills.map((fill) => rgb(fill, env));
    // 0 档与 1 档必须分得开：空格子与「练过一点」是这张图最要紧的一次区分
    const step01 = contrast(shades[0], shades[1]);
    figures.push(`${theme} 0/1=${step01.toFixed(2)}`);
    assert.ok(step01 >= 1.3, `${theme} 主题下 0 档与 1 档只差 ${step01.toFixed(2)} : 1`);
    // 逐档都看得出变化，且一路加深（明度单调）
    for (let level = 1; level < 5; level++) {
      const step = contrast(shades[level - 1], shades[level]);
      figures.push(`${theme} ${level - 1}/${level}=${step.toFixed(2)}`);
      assert.ok(step >= 1.2, `${theme} 主题下第 ${level} 档与上一档只差 ${step.toFixed(2)} : 1`);
      assert.ok(
        luminance(shades[level]) < luminance(shades[level - 1]) ||
          luminance(shades[level]) > luminance(shades[level - 1]),
        '两档一样亮',
      );
    }
    // 空格子要在面板底色上看得出来：靠边框（底色差本来就极小，这是刻意的）
    const edge = contrast(rgb(borders[0], env), rgb(env['--surface'], env));
    figures.push(`${theme} 边框/面板=${edge.toFixed(2)}`);
    assert.ok(edge >= 1.2, `${theme} 主题下空格子的边框压在面板上只有 ${edge.toFixed(2)} : 1`);
    // 今天那圈描边画在格间的空隙里（压面板底色），三套主题都远超图形的 3 : 1
    const ring = contrast(rgb(cascade(css, '.calToday').outline.split(/\s+/).pop(), env), rgb(env['--surface'], env));
    figures.push(`${theme} 今天描边=${ring.toFixed(2)}`);
    assert.ok(ring >= 3, `${theme} 主题下今天那圈描边只有 ${ring.toFixed(2)} : 1`);
  }
  assert.ok(figures.length > 0);
});

/**
 * 一个「只有类名、没有祖先、没有状态」的元素在样式表里的**有效层叠**：顶格规则里，
 * 选择器是单个复合选择器、限定条件又全在这些类名里的，按（特异性，源序）取胜出的那条。
 * 与浏览器同口径，所以它抓得住「后写的同特异性规则把前面的盖掉」——只比对 className
 * 的断言对这类 bug 是瞎的（图例五个色块挂着 calLv1–4，却全被写在后面的 .calKey 盖成了底色）。
 */
function effectiveStyle(css, classes) {
  const want = new Set(classes);
  const winners = new Map();
  for (const rule of parseRules(stripComments(css))) {
    if (rule.at !== null) continue;
    for (const selector of rule.selector.split(',')) {
      const parts = compounds(selector);
      if (parts.length !== 1) continue;
      const quals = [...parts[0].quals];
      if (quals.length === 0) continue;
      if (!quals.every((q) => q.startsWith('.') && want.has(q.slice(1)))) continue;
      const spec = specificity(selector);
      for (const [prop, value] of declarations(rule.body)) {
        const current = winners.get(prop);
        const order = current ? cmpSpec(spec, current.spec) : 1;
        if (!current || order > 0 || (order === 0 && rule.start > current.start)) {
          winners.set(prop, { value, spec, start: rule.start });
        }
      }
    }
  }
  return Object.fromEntries([...winners].map(([prop, { value }]) => [prop, value]));
}

test('the effective-cascade helper picks the same winner the browser would', () => {
  // 同特异性：写在后面的赢
  assert.equal(effectiveStyle('.a { background: red; } .b { background: blue; }', ['a', 'b']).background, 'blue');
  assert.equal(effectiveStyle('.b { background: blue; } .a { background: red; }', ['a', 'b']).background, 'red');
  // 特异性更高的赢，不论先后
  assert.equal(
    effectiveStyle('.a.b { background: green; } .b { background: blue; }', ['a', 'b']).background,
    'green',
  );
  // 元素身上没有的类不参与
  assert.equal(effectiveStyle('.a { background: red; } .c { background: pink; }', ['a']).background, 'red');
  // 带祖先的规则不算（这个元素没有祖先语境）
  assert.equal(effectiveStyle('.x .a { background: pink; }', ['a']).background, undefined);
});

test('the legend swatches really paint the five steps, not five copies of the empty cell', () => {
  const css = fs.readFileSync(CSS, 'utf8');
  const component = code(fs.readFileSync(COMPONENT, 'utf8'));

  // 图例的色块挂的是和格子同一套类
  assert.match(component, /styles\.calDay, styles\.calKey, styles\[`calLv\$\{level\}`\]/);

  // 有效层叠：五格各画各的一档，且与格子上同一档逐字相同
  const swatch = (level) =>
    effectiveStyle(css, level === 0 ? ['calDay', 'calKey'] : ['calDay', 'calKey', `calLv${level}`]);
  const cell = (level) => effectiveStyle(css, level === 0 ? ['calDay'] : ['calDay', `calLv${level}`]);
  const painted = [0, 1, 2, 3, 4].map((level) => swatch(level).background);

  assert.equal(painted[0], 'var(--surface-alt)', '0 档的色块就是空格子的底色');
  assert.equal(painted[4], 'var(--accent)', '满档的色块是整块区色');
  for (const level of [0, 1, 2, 3, 4]) {
    assert.equal(painted[level], cell(level).background, `第 ${level} 档的色块和格子画得不一样`);
  }
  assert.equal(new Set(painted).size, 5, `五个色块里有重样的：${painted.join(' | ')}`);
  assert.equal(
    painted.filter((value) => value === 'var(--surface-alt)').length,
    1,
    '只有 0 档该是底色——其余几格被谁盖成底色了',
  );

  // 根因守卫：.calKey 只管尺寸。它写在 .calLv1–4 之后、特异性又相同，
  // 一旦在这里声明长相，层叠上赢的就是它
  const key = cascade(css, '.calKey');
  for (const prop of ['background', 'background-color', 'border', 'border-color']) {
    assert.equal(key[prop], undefined, `.calKey 不该声明 ${prop}：它会把整条色阶盖掉`);
  }
  assert.ok(key.width && key.height, '.calKey 还是要给尺寸的');
});

test('the fade runs once and stops dead under reduced motion or with the fx switch off', () => {
  const css = fs.readFileSync(CSS, 'utf8');
  const grid = cascade(css, '.calGrid');

  // 一次性：既不 infinite，也不常驻
  assert.match(grid.animation, /^calFade \d+ms cubic-bezier\([^)]*\) both$/);
  assert.doesNotMatch(grid.animation, /infinite/);
  // 只动 opacity / transform
  const frames = parseRules(stripComments(css)).filter((rule) => rule.at === '@keyframes calFade');
  assert.ok(frames.length >= 2, '找不到 calFade 的关键帧');
  for (const frame of frames) {
    for (const [prop] of frame.body.split(';').map((one) => [one.split(':')[0].trim()]).filter(([p]) => p)) {
      assert.ok(['opacity', 'transform'].includes(prop), `关键帧动了 ${prop}，只准动 opacity / transform`);
    }
  }
  // 减动效：降级块里真的关掉（同主体、同特异性、写在后面——reduced-motion.test.mjs 会逐条复核层叠）
  const reduced = parseRules(stripComments(css)).filter(
    (rule) => rule.inReduced && rule.selector.split(',').some((one) => one.trim() === '.calGrid'),
  );
  assert.ok(reduced.length > 0, '减动效块里没有 .calGrid');
  assert.ok(reduced.some((rule) => /animation:\s*none/.test(rule.body)));
  // 光效关：同样静止
  const off = parseRules(stripComments(css)).filter(
    (rule) => !rule.inReduced && /data-fx='off'/.test(rule.selector) && /\.calGrid/.test(rule.selector),
  );
  assert.ok(off.length > 0, "光效关（data-fx='off'）时格子还在淡入");
  assert.ok(off.some((rule) => /animation:\s*none/.test(rule.body)));
  // 不加常驻动画（大厅允许克制动效，但不许循环）
  assert.doesNotMatch(css, /\.cal\w*[^{]*\{[^}]*infinite/s);
});

// ---------------------------------------------------------------------------
// 4. 字典与落点

test('both dictionaries name the calendar, interpolate its numbers and read as that language', () => {
  for (const [lang, dict] of Object.entries(DICT)) {
    const p = dict.progress;
    for (const key of ['calendarTitle', 'calendarLegendLow', 'calendarLegendHigh', 'calendarEmpty', 'calendarStart']) {
      assert.ok(p[key]?.trim().length > 0, `${lang} 的 ${key} 是空的`);
    }
    assert.match(p.calendarStreak(5, 12), /5[\s\S]*12/, `${lang} 的连续天数要写出两个数`);
    // 概括只说「近 N 周练了 M 天」；连续天数由 calendarStreak 那行可见文字负责
    assert.equal(p.calendarAria.length, 2, `${lang} 的概括不该再收连续天数`);
    const aria = p.calendarAria(26, 34);
    for (const piece of ['26', '34']) {
      assert.ok(aria.includes(piece), `${lang} 的概括漏了 ${piece}`);
    }
    assert.equal(p.calendarAria(26, 34, 5, 12), aria, `${lang} 的概括不该因为多传参数而变`);
    assert.equal(p.calendarAriaEmpty(26).includes('26'), true);
    const day = p.calendarDay('2026-10-31', 3, 47);
    for (const piece of ['2026-10-31', '3', '47']) {
      assert.ok(day.includes(piece), `${lang} 的悬停提示漏了 ${piece}`);
    }
    assert.ok(p.calendarDayNone('2026-10-31').includes('2026-10-31'));
    // 12 个月都有名字，没有「undefined」漏出来
    for (let month = 1; month <= 12; month++) {
      assert.ok(p.calendarMonth(month).trim().length > 0, `${lang} 的第 ${month} 月没有标签`);
      assert.doesNotMatch(p.calendarMonth(month), /undefined|NaN/);
    }
  }
  // 两种语言必须真的翻过（不是考试专名）
  for (const key of ['calendarTitle', 'calendarLegendLow', 'calendarLegendHigh', 'calendarEmpty', 'calendarStart']) {
    assert.notEqual(DICT.zh.progress[key], DICT.en.progress[key], `${key} 没翻`);
  }
  assert.notEqual(DICT.zh.progress.calendarMonth(10), DICT.en.progress.calendarMonth(10));
  // 英文的单复数不许写成「1 sessions」
  assert.match(DICT.en.progress.calendarDay('2026-10-31', 1, 1), /1 session · 1 question/);
  assert.match(DICT.en.progress.calendarDay('2026-10-31', 2, 2), /2 sessions · 2 questions/);
});

test('the panel mounts the calendar above the trend and hands it the raw session list', () => {
  const panel = fs.readFileSync(PANEL, 'utf8');
  const source = code(panel);

  assert.match(source, /import Calendar from '\.\/Calendar';/);
  const tag = jsxOpening(source, '<Calendar');
  assert.ok(tag, '面板上没挂日历');
  assert.equal(attrValue(tag.attrs.get('sessions')), 'records.s', '日历读的是整份场次历史');
  assert.equal(attrValue(tag.attrs.get('onStart')), 'onBack', '空态的下一步＝回大厅开一场');

  // 落点：统计块之后、最近场次之前
  assert.ok(source.indexOf('t.progress.accuracyNote') < source.indexOf('<Calendar'), '日历该在统计块之后');
  assert.ok(source.indexOf('<Calendar') < source.indexOf('t.progress.sessionsTitle'), '日历该在最近场次之前');

  // 清空记录后日历跟着清空：面板不缓存场次，records.s 一变就重算
  assert.doesNotMatch(panel, /useState[^;]*records\.s/, '场次不许被复制进 state');
  const kept = effects(fs.readFileSync(COMPONENT, 'utf8'));
  assert.equal(kept.length, 1, '日历自己也只有一个 effect（量视口），没有缓存层');
  const component = code(fs.readFileSync(COMPONENT, 'utf8'));
  assert.match(component, /useMemo\(\(\) => calendarView\(sessions, \{ weeks \}\), \[sessions, weeks\]\)/);
});
