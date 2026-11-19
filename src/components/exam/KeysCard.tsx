'use client';

// 答题页的快捷键速查卡（Design §30，P12）：按 ? 弹出，再按 ? / Esc / 点遮罩关掉。
// 清单在 lib/shortcuts.ts（唯一出处），这里只管画、管焦点。
//
// - 开着时答题快捷键一律失效（按 A 不选项、Enter 不批改、←→ 不切题）：那一下由 ExamApp 的 onKey
//   统一拦——答题页的按键路由只有那一处，两处各拦一半早晚对不上。Esc 与再按一次 ? 也在那里关。
// - 这里只接 Tab / Shift+Tab 的焦点陷阱（复用工牌那套 nextFocus）：不接的话焦点一按就跑到
//   身后被遮住的答题页上，看不见在哪、回车还会按到看不见的按钮。
// - 关掉后焦点回到打开前那个元素：挂载时记下 activeElement，卸载（即关掉）时还回去。
// - 不碰任何计时器：Mock 的倒计时与节奏条照走，这张卡不暂停考试。
// - 安静：没有光效、没有阴影光晕，进场只有一次 120ms 的 opacity 淡入（减动效 / 光效关时直接出现，见 CSS）。

import { useEffect, useId, useRef } from 'react';
import { nextFocus } from '@/components/badge/focusTrap';
import {
  EXAM_MODE_LABEL,
  SHORTCUT_KEY,
  SHORTCUT_NOTE,
  isCapJoiner,
  shortcutsFor,
  type ExamMode,
} from '@/lib/shortcuts';
import styles from './KeysCard.module.css';

/**
 * 顶栏副栏上那颗安静的小钮：不知道 ? 的人靠它发现速查卡。
 * 触屏没有物理键盘，速查没有意义——`(hover: none) and (pointer: coarse)` 下整颗不画（见 CSS）。
 *
 * onKeyDown 只做一件事：焦点在这颗钮上时，Enter / 空格归按钮自己（浏览器的默认激活 → onClick）。
 * ExamApp 挂在 window 上的 onKey 只放过 INPUT / SELECT / TEXTAREA，不拦这一下的冒泡，
 * 键盘 Tab 过来按 Enter 就会被当成答题页的 Enter——卡片不开，当前题反倒被批改了（交叉审查 2026-11-19）。
 * 只拦这两个键，? / Esc / 方向键照旧交给全局那一处路由。
 */
export function KeysButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={styles.keysBtn}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
      }}
      aria-label="Keyboard shortcuts"
      aria-keyshortcuts={SHORTCUT_KEY}
      aria-haspopup="dialog"
      aria-expanded={open}
      title={`Keyboard shortcuts (${SHORTCUT_KEY})`}
    >
      <span aria-hidden="true">{SHORTCUT_KEY}</span>
    </button>
  );
}

export default function KeysCard({ mode, onClose }: { mode: ExamMode; onClose: () => void }) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  // 焦点移进弹层（模态对话框的本分：读屏这才念得到标题），关掉后还给打开前那个元素——
  // 顶栏那颗钮，或按 ? 时的 body。元素已经不在了的话 focus() 本身就是空操作
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  // Tab / Shift+Tab 只在弹层里的停靠点之间走（现在就「Close」一颗，首尾相接）。
  // 焦点在面板上（刚打开那一下）时 Tab 去第一个停靠点；不是 Tab 就不拦（Esc 与 ? 归 onKey）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const next = nextFocus(e, [closeRef.current], document.activeElement);
      if (!next) return;
      e.preventDefault();
      next.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className={styles.title}>
          Keyboard shortcuts <span className={styles.mode}>{EXAM_MODE_LABEL[mode]}</span>
        </h2>

        <dl className={styles.list}>
          {shortcutsFor(mode).map((one) => (
            <div key={one.caps.join(' ')} className={styles.row}>
              <dt className={styles.caps}>
                {one.caps.map((cap, at) =>
                  isCapJoiner(cap) ? (
                    <span key={at} className={styles.joiner}>
                      {cap}
                    </span>
                  ) : (
                    <kbd key={at} className={styles.kbd}>
                      {cap}
                    </kbd>
                  ),
                )}
              </dt>
              <dd className={styles.what}>{one.action}</dd>
            </div>
          ))}
        </dl>

        <p className={styles.note}>{SHORTCUT_NOTE[mode]}</p>

        {/* 底下只放一颗「Close」：怎么关卡片，清单里 ? 与 Esc 那两行已经写了——
            键名一律从 lib/shortcuts 来，这里不另写一份 */}
        <div className={styles.foot}>
          <button ref={closeRef} type="button" className={styles.closeBtn} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
