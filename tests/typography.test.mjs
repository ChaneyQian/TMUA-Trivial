import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { cascade, declarations, stripComments } from './helpers/css-rules.mjs';

const globals = fs.readFileSync('src/app/globals.css', 'utf8');
const rules = globals.replace(/@import[^;]*;/g, '');

test('the package and global stylesheet no longer reference Computer Modern', () => {
  assert.doesNotMatch(fs.readFileSync('package.json', 'utf8'), /computer-modern/i);
  assert.doesNotMatch(globals, /computer-modern/i);
});

test('global imports provide all self-hosted weights and styles with swap on every face', () => {
  const expected = new Map([
    ['@fontsource-variable/source-serif-4/standard.css', ['Source Serif 4 Variable', '200 900', 'normal']],
    ['@fontsource-variable/source-serif-4/standard-italic.css', ['Source Serif 4 Variable', '200 900', 'italic']],
  ]);
  for (const [pkg, family, weights] of [
    ['ibm-plex-sans', 'IBM Plex Sans', [400, 500, 600, 700]],
    ['ibm-plex-mono', 'IBM Plex Mono', [400, 500, 600, 700]],
    ['noto-serif-sc', 'Noto Serif SC', [400, 600, 700]],
    ['noto-sans-sc', 'Noto Sans SC', [400, 500, 600, 700]],
  ]) {
    for (const weight of weights) {
      expected.set('@fontsource/' + pkg + '/' + weight + '.css', [family, String(weight), 'normal']);
    }
  }

  const css = stripComments(globals);
  const imports = [...css.matchAll(/^@import '([^'\r\n]+)';$/gm)];
  assert.equal(imports.length, css.match(/@import\b/gi)?.length, 'one import per line');
  assert.equal(css.slice(0, imports.at(-1)?.index).replace(/@import[^;]*;/g, '').trim(), '', 'imports first');
  assert.doesNotMatch(css, /font-style\s*:\s*roman\b/i);

  for (const [, file] of imports) {
    assert.ok(expected.has(file), 'unexpected or duplicate import ' + file);
    const source = stripComments(fs.readFileSync(path.join('node_modules', file), 'utf8'));
    assert.doesNotMatch(source, /font-style\s*:\s*roman\b/i, file);
    const faces = [...source.matchAll(/@font-face\s*\{([^}]*)\}/gi)];
    assert.ok(faces.length, 'missing @font-face in ' + file);
    for (const [, body] of faces) {
      const face = Object.fromEntries(declarations(body));
      assert.equal(face['font-display'], 'swap', file);
      const family = face['font-family'].replace(/['"]/g, '');
      assert.deepEqual([family, face['font-weight'], face['font-style']], expected.get(file), file);
    }
    expected.delete(file);
  }
  assert.deepEqual([...expected.keys()], [], 'missing font imports');
});

test('bilingual typography tokens pair Latin and Chinese faces and enable optical sizing', () => {
  const root = cascade(rules, ':root');
  for (const token of ['--font-display', '--font-content']) {
    assert.match(root[token], /^'Source Serif 4 Variable', 'Noto Serif SC',/);
  }
  assert.match(root['--font-ui'], /^'IBM Plex Sans', 'Noto Sans SC',/);
  assert.match(root['--font-mono'], /^'IBM Plex Mono',/);
  assert.equal(root['--content-font'], 'var(--font-content)');
  assert.equal(root['--content-size'], '16px');
  assert.equal(root['--katex-scale'], '1.08');
  assert.equal(cascade(rules, 'body')['font-optical-sizing'], 'auto');
});

test('live and aligned counters use tabular lining figures', () => {
  for (const [file, selectors] of [
    ['exam/Exam.module.css', ['.cbtHeaderRight', '.scoreBig', '.recordSummary strong', '.navCell']],
    ['deck/Deck.module.css', ['.no', '.badge']],
    ['badge/IdBadge.module.css', ['.serial']],
  ]) {
    const css = fs.readFileSync(path.join('src/components', file), 'utf8');
    for (const selector of selectors) {
      assert.equal(cascade(css, selector)['font-variant-numeric'], 'tabular-nums lining-nums', selector);
    }
  }
});
