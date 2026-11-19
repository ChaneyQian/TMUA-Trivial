'use client';

// 做题日历（Design §28，P12）：进度面板里那块格子图。一列一周、一行一个星期几（周一在上）、
// 一格一天，颜色深浅＝当天作答的题数。分天与连续天数的口径全在 lib/calendar 里，这里只管画。
//
// - 读屏：整块一个 role="img" + 一句概括的 aria-label（练了多少天、当前连续、最长）。
//   182 个格子不该一个个进 Tab 序（格子是 span，不可聚焦），也不该让读屏逐格念日期。
//   悬停的精确日期走原生 title（不引库）——鼠标能拿到，读屏那份信息已由 aria-label 概括。
// - 动效：面板打开时整块淡入一次（只动 opacity / transform），不常驻；
//   减动效与光效关（<html data-fx="off">）下完全静止，两处降级都在 Progress.module.css 里。
// - 空态：照样画一片空格子（这张图本身就是「还没练」的说明），再给一句引导和一个下一步按钮。

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { calendarView, weeksForWidth } from '@/lib/calendar';
import { useLang } from '@/lib/LangContext';
import type { SessionRecord } from '@/lib/records';
import styles from './Progress.module.css';

interface Props {
  /** records.s：新场次在前。日历按本地日期自己分天，不在乎顺序 */
  sessions: SessionRecord[];
  /** 空态的下一步：回大厅开一场（§17-B4 空态要有动作） */
  onStart: () => void;
}

export default function Calendar({ sessions, onStart }: Props) {
  const { t } = useLang();

  // 列数按视口宽度分档（窄屏少显示几周，格子才不至于缩到看不清）。
  // 列宽是 1fr，所以这个数只影响格子大小，不影响「会不会横向溢出」。
  //
  // 第一帧就按真实视口算（惰性初值）：这个面板不进静态导出的首帧——舞台的 stageView 初值恒为
  // 'deck'，日历只在用户点开进度之后才挂载——所以读 window 不会造成水合不一致。
  // 先按桌面档再用 effect 修的话，375 / 320 上会先画 26 列、下一帧跳回 17 / 14 列，
  // 下方内容位移 44–59px（交叉审查实测）。
  // 服务端（拿不到 window）仍按桌面档：weeksForWidth(0) 就是 CALENDAR_WEEKS。
  // resize 时重算；值没变时 setState 不触发重渲染（React 自己比对），拖窗口不会一路重画
  const [weeks, setWeeks] = useState(() =>
    weeksForWidth(typeof window === 'undefined' ? 0 : window.innerWidth),
  );
  useEffect(() => {
    const measure = () => setWeeks(weeksForWidth(window.innerWidth));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const view = useMemo(() => calendarView(sessions, { weeks }), [sessions, weeks]);
  // 窗口里一天都没练：既包括「从没练过」，也包括「练过但都在半年以前」
  const empty = view.activeDays === 0;

  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>{t.progress.calendarTitle}</h3>
        {!empty && (
          <span className={styles.sectionSub}>
            {t.progress.calendarStreak(view.current, view.longest)}
          </span>
        )}
      </div>

      <div
        className={styles.cal}
        style={{ '--cal-weeks': view.weeks } as CSSProperties}
        role="img"
        // 只说练了多少天：连续天数就在旁边那行可见文字里，读屏不必听两遍
        aria-label={
          empty
            ? t.progress.calendarAriaEmpty(view.weeks)
            : t.progress.calendarAria(view.weeks, view.activeDays)
        }
      >
        <div className={styles.calMonths}>
          {view.months.map((label) => (
            <span
              key={`${label.month}-${label.column}`}
              className={styles.calMonth}
              style={{ gridColumn: `${label.column + 1} / span ${label.span}` }}
            >
              {t.progress.calendarMonth(label.month)}
            </span>
          ))}
        </div>

        <div className={styles.calGrid}>
          {view.days.map((day) => (
            <span
              key={day.key}
              className={[
                styles.calDay,
                // 0 档没有自己的类（就是格子本来的样子）；本周还没到的那几格只占位
                day.future ? styles.calFuture : styles[`calLv${day.level}`],
                day.today ? styles.calToday : '',
              ]
                .filter(Boolean)
                .join(' ')}
              title={
                day.future
                  ? undefined
                  : day.sessions > 0
                    ? t.progress.calendarDay(day.key, day.sessions, day.questions)
                    : t.progress.calendarDayNone(day.key)
              }
            />
          ))}
        </div>
      </div>

      {empty ? (
        <>
          <p className={styles.empty}>{t.progress.calendarEmpty}</p>
          <button type="button" className={`${styles.ghost} ${styles.calStart}`} onClick={onStart}>
            {t.progress.calendarStart}
          </button>
        </>
      ) : (
        <p className={styles.calLegend} aria-hidden="true">
          {t.progress.calendarLegendLow}
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              // 和格子同一套类：底色与四档都由 .calDay / .calLvN 画，.calKey 只管尺寸
              className={[styles.calDay, styles.calKey, styles[`calLv${level}`]]
                .filter(Boolean)
                .join(' ')}
            />
          ))}
          {t.progress.calendarLegendHigh}
        </p>
      )}
    </section>
  );
}
