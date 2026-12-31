import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { daylightSlot, FIELD_VIEWBOX, ZONE_FIELDS } from '../src/components/ambient/zoneFields.ts';
import {
  classicBankBars,
  COVER_VECTORS,
  COVER_VIEWBOX,
  grillHeatLevel,
} from '../src/components/deck/craftGeometry.ts';
import { coverVariant, ZONE_IDS, ZONES } from '../src/components/deck/zones.ts';
import { cascade, declarations, parseRules, stripComments } from './helpers/css-rules.mjs';
import { code } from './helpers/source.mjs';

const AMBIENT_CSS = 'src/components/ambient/Ambient.module.css';
const CRAFT_TSX = 'src/components/deck/CardCraft.tsx';
const CRAFT_CSS = 'src/components/deck/CardCraft.module.css';
const DECK_CSS = 'src/components/deck/Deck.module.css';
const EXAM_TSX = 'src/components/exam/ExamApp.tsx';

test('all five zones generate finite mathematical ambient fields and valid daylight slots', () => {
  assert.equal(FIELD_VIEWBOX, '0 0 1440 900');
  for (const id of ZONE_IDS) {
    const field = ZONE_FIELDS[id];
    assert.ok(field, `missing ambient field for ${id}`);
    assert.ok(field.primary.length > 0 && field.secondary.length > 0, `${id} needs primary and secondary geometry`);
    for (const d of [...field.primary, ...field.secondary]) {
      assert.doesNotMatch(d, /NaN|Infinity|undefined/, `${id} path has invalid number: ${d}`);
    }
    for (const [x, y] of field.marks) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), `${id} mark not finite`);
    }
  }
  // 04 Board 右侧标尺必须同时出现长刻度（18px）与短刻度（9px）
  const boardTicks = ZONE_FIELDS.board.secondary.filter((d) => d.startsWith('M 1244 '));
  assert.ok(boardTicks.some((d) => d.includes('L 1262 ')), 'Board major ticks (18px) missing');
  assert.ok(boardTicks.some((d) => d.includes('L 1253 ')), 'Board minor ticks (9px) missing');

  // 时段分档边界与非法输入兜底
  assert.equal(daylightSlot(5), 'morning');
  assert.equal(daylightSlot(10), 'morning');
  assert.equal(daylightSlot(11), 'day');
  assert.equal(daylightSlot(15), 'day');
  assert.equal(daylightSlot(16), 'dusk');
  assert.equal(daylightSlot(19), 'dusk');
  assert.equal(daylightSlot(20), 'night');
  assert.equal(daylightSlot(0), 'night');
  assert.equal(daylightSlot(4), 'night');
  assert.equal(daylightSlot(-1), 'night');
  assert.equal(daylightSlot(29), 'morning');
  assert.equal(daylightSlot(Number.NaN), 'day');
});

test('card craft helpers compute forge heat levels, classic bank proportions, and anchored vectors', () => {
  assert.equal(grillHeatLevel(-5), 0);
  assert.equal(grillHeatLevel(0), 0);
  assert.equal(grillHeatLevel(Number.NaN), 0);
  assert.equal(grillHeatLevel(1), 1);
  assert.equal(grillHeatLevel(3), 1);
  assert.equal(grillHeatLevel(4), 2);
  assert.equal(grillHeatLevel(8), 2);
  assert.equal(grillHeatLevel(9), 3);
  assert.equal(grillHeatLevel(16), 3);
  assert.equal(grillHeatLevel(17), 4);
  assert.equal(grillHeatLevel(28), 4);
  assert.equal(grillHeatLevel(29), 5);

  const bars = classicBankBars([
    { id: 'TMUA', done: 50, total: 200 },
    { id: 'MAT', done: 300, total: 100 },
    { id: 'EMPTY', done: 0, total: 0 },
    { id: 'ECAA', done: -5, total: 100 },
  ]);
  assert.deepEqual(
    bars.map((b) => [b.id, b.sharePct, b.donePct]),
    [
      ['TMUA', 50, 25],
      ['MAT', 25, 100],
      ['ECAA', 25, 0],
    ],
  );
  assert.deepEqual(classicBankBars([]), []);

  assert.equal(COVER_VIEWBOX, '0 0 340 224');
  for (const id of ZONE_IDS) {
    const vec = COVER_VECTORS[id];
    assert.ok(vec.mid.length > 0 && vec.fg.length > 0, `${id} needs cover mid and fg vectors`);
    for (const d of [...vec.mid, ...vec.fg]) {
      assert.doesNotMatch(d, /NaN|Infinity|undefined/);
    }
  }
  assert.equal(COVER_VECTORS.sealed.anchorFg, true, 'sealed wax guilloché stays anchored to the wax seal');
});

test('cover craft keeps foreground strokes hollow, co-moves foil with foreground, and guards specimen states', () => {
  const craftTsx = fs.readFileSync(CRAFT_TSX, 'utf8');
  const craftCss = stripComments(fs.readFileSync(CRAFT_CSS, 'utf8'));
  const ambientCss = stripComments(fs.readFileSync(AMBIENT_CSS, 'utf8'));

  // .vecFg 必须纯描边（不得被任何规则改成实心 fill）
  assert.equal(cascade(craftCss, '.vecFg').fill, 'none');
  for (const rule of parseRules(craftCss)) {
    if (!rule.selector.includes('.vecFg')) continue;
    for (const [prop, val] of declarations(rule.body)) {
      if (prop === 'fill') assert.equal(val, 'none', `${rule.selector} unexpectedly fills .vecFg with ${val}`);
    }
  }

  // 性能纪律：无 filter、无 backdrop-filter、无 will-change、无 mix-blend-mode
  assert.doesNotMatch(craftCss, /filter\s*:|backdrop-filter|will-change|mix-blend-mode/);

  // 箔金蒙版与前景在同一个 .parallaxFg SVG 中，并使用显式 userSpaceOnUse
  assert.match(craftTsx, /maskUnits="userSpaceOnUse"/);
  assert.match(craftTsx, /maskContentUnits="userSpaceOnUse"/);
  assert.ok(
    craftTsx.indexOf('className={styles.parallaxFg}') < craftTsx.indexOf('className={styles.foilGroup}'),
    'foil group must live inside parallaxFg so foil never drifts from foreground geometry',
  );
  // 缺失数据时不编造虚假状态，非前牌对读屏隐藏
  assert.match(craftTsx, /if \(!sealed \|\| sealed\.phase === null\) return null;/);
  assert.match(craftTsx, /aria-hidden=\{hidden\}/);

  // Ambient：.field 局部解析区色避免淡出串色，与 .lensField 同为 100vw×100vh，non-scaling-stroke 挂到 path/circle
  const fieldRule = cascade(ambientCss, '.field');
  const lensFieldRule = cascade(ambientCss, '.lensField');
  assert.equal(fieldRule.width, '100vw');
  assert.equal(fieldRule.height, '100vh');
  assert.equal(lensFieldRule.width, '100vw');
  assert.equal(lensFieldRule.height, '100vh');
  assert.ok(fieldRule['--field-primary'], '.field must resolve --field-primary locally');
  assert.match(ambientCss, /\.fieldSvg path,\s*\.fieldSvg circle \{\s*vector-effect: non-scaling-stroke;/);

  // Diagnostic 介绍页双入口均点亮 data-diag-intro
  const examTsx = fs.readFileSync(EXAM_TSX, 'utf8');
  assert.match(examTsx, /data-diag-intro=\{isDiagIntro \? 'true' : undefined\}/);
});

const lum = (hex) => {
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('all twelve zone × theme primary quick-start button pairs meet WCAG AA contrast', () => {
  const css = stripComments(fs.readFileSync(DECK_CSS, 'utf8'));
  for (const theme of ['light', 'dark', 'sepia']) {
    for (const zone of ['classic', 'grill', 'trivial', 'sealed']) {
      const sel =
        theme === 'light'
          ? `.card[data-zone='${zone}']`
          : `:global([data-theme='${theme}']) .card[data-zone='${zone}']`;
      const decl = cascade(css, sel);
      assert.match(decl['--zone-btn-bg'] ?? '', /^#[0-9a-f]{6}$/i, `${theme} ${zone} missing --zone-btn-bg`);
      assert.match(decl['--zone-btn-fg'] ?? '', /^#[0-9a-f]{6}$/i, `${theme} ${zone} missing --zone-btn-fg`);
      const ratio = contrast(decl['--zone-btn-bg'], decl['--zone-btn-fg']);
      assert.ok(ratio >= 4.5, `${theme} ${zone} CTA contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
    }
  }
});

test('mobile touch devices ship 640w/960w covers, shed offscreen masks and kenBurns, and gate lens geometry', () => {
  // 4 张物理封面各带 640w / 960w 轻图并真实落盘；05 密卷保留渐变兜底不发多余 404
  assert.equal(coverVariant('classic.jpg', 640), 'classic-640.jpg');
  for (const zone of ZONES) {
    if (zone.id === 'sealed') {
      assert.equal(zone.coverWidths, undefined, 'sealed keeps its CSS gradient fallback without extra cover sources');
      continue;
    }
    assert.deepEqual(zone.coverWidths, [640, 960], `${zone.id} needs 640w/960w variants`);
    for (const w of zone.coverWidths) {
      const file = `public/cards/${coverVariant(zone.cover, w)}`;
      assert.equal(fs.existsSync(file), true, `missing mobile cover variant ${file}`);
    }
  }

  // 触屏端（hover: none）：隐藏 5 张卡的 SVG 箔金蒙版、停用 kenBurns、去背景径向蒙版、收短光晕淡变
  const craftCss = stripComments(fs.readFileSync(CRAFT_CSS, 'utf8'));
  const deckCss = stripComments(fs.readFileSync(DECK_CSS, 'utf8'));
  const ambientCss = stripComments(fs.readFileSync(AMBIENT_CSS, 'utf8'));
  assert.equal(cascade(craftCss, '.foilGroup', { media: '(hover: none)' }).display, 'none');
  assert.equal(cascade(deckCss, '.slotFront .cover', { media: '(hover: none)' }).animation, 'none');
  assert.equal(cascade(ambientCss, '.grid', { media: '(hover: none)' })['mask-image'], 'none');
  assert.equal(cascade(ambientCss, '.field', { media: '(hover: none)' })['mask-image'], 'none');
  assert.equal(cascade(ambientCss, '.field', { media: '(hover: none)' }).transition, 'none');
  assert.match(cascade(ambientCss, '.glow', { media: '(hover: none)' }).transition ?? '', /opacity 200ms/);

  // 透镜矢量用 useSyncExternalStore 按精确指针门控，触屏与 SSR 不挂隐藏 SVG
  const ambientTsx = fs.readFileSync('src/components/ambient/AmbientBackdrop.tsx', 'utf8');
  assert.match(ambientTsx, /useSyncExternalStore\(/);
  assert.match(ambientTsx, /\{showLensField && \(/);

  // 样式隔离：@property --drag 不继承（写到 5 张 .card 只重算 5 节点而非 340+ 子树），
  // .card / .face 声明 contain，--front-tint 只挂 .dots 不挂 .deck，触屏切断 --lit-* 对根层 --tint 的级联
  const globalsCss = stripComments(fs.readFileSync('src/app/globals.css', 'utf8'));
  assert.match(globalsCss, /@property --drag\s*\{[\s\S]*?inherits:\s*false;/);
  assert.equal(cascade(deckCss, '.card').contain, 'layout style');
  assert.equal(cascade(deckCss, '.face').contain, 'layout style paint');
  const deckTsx = code(fs.readFileSync('src/components/deck/CardDeck.tsx', 'utf8'));
  const dotsAt = deckTsx.indexOf('className={styles.dots}');
  assert.ok(dotsAt > 0 && deckTsx.indexOf("'--front-tint'", dotsAt) > dotsAt, '--front-tint 应只挂在 .dots 上');
  assert.equal(deckTsx.slice(0, dotsAt).includes('--front-tint'), false, '--front-tint 不得挂在 .deck 根节点');
  const touchBackdrop = cascade(ambientCss, '.backdrop', { media: '(hover: none)' });
  assert.equal(touchBackdrop['--lit-minor'], 'transparent');
  assert.equal(touchBackdrop['--field-lit-primary'], 'transparent');
});
