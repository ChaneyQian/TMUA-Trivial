// 构建期预生成：扫 data\ 下的题库 → public\exam\ 下的静态 JSON + 图片
//
// 这是选项解析逻辑的唯一所在地。静态化之后应用端不再读盘，
// 「哪些题能自动判分」在这里一次性判完，index.json 里只留下能判分的题，
// 所以设置页显示的题数是精确值，不再是「约 N 题」。
//
//   public\exam\index.json   [{ qid, db }]，用于统计题数和随机抽题
//   public\exam\q\<qid>.json 单题全文（题面/选项/答案/解析）
//   public\exam\img\<name>   题面引用的图片
//   public\exam\diag.json    7.5+ Diagnostic 的两卷及加练题池（见 scripts\diag75-papers.mjs）

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DIAG75_COMPENDIUM_SPEC } from './diag75-compendium.mjs';
import {
  DIAG75_PAPER_SIZE,
  diagnosticPapersJson,
  diagnosticPoolQids,
  paper1FromEnv,
  paper1Problems,
  reservedQids,
  selectPaper2,
} from './diag75-papers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BANK = process.env.BANK_PATH ? path.resolve(process.env.BANK_PATH) : path.join(ROOT, 'data');
// EXAM_OUT 只给测试用：node --test 并行跑多个测试文件，若它们都往 public\exam
// 里 rm -rf + 重建，就会互相把对方读到一半的产物删掉。
const OUT = process.env.EXAM_OUT ? path.resolve(process.env.EXAM_OUT) : path.join(ROOT, 'public', 'exam');
// 理智底线：收尾时可判分题数低于这个数就硬失败。防的是「题库目录配错 / 同步没跑完 /
// 盘挂了」这类灾难——它们产出的是一个结构完好但几乎空的站点，构建成功、部署成功、
// 静默上线，没人会收到任何信号。现库 2000+ 题，1000 离得够远，不会被日常增删碰到。
// MIN_GRADEABLE 只给测试用：合成题库只有两三道题，测的是解析行为不是题量。
const MIN_GRADEABLE = /^\d+$/.test(process.env.MIN_GRADEABLE || '')
  ? Number(process.env.MIN_GRADEABLE)
  : 1000;

// 'TMUA Mock' 是题库源里的独立顶层库（原先嵌在 TMUA/Mock 下，2026-08 提升出来）。
// 目录名带空格无妨：这里只拿它拼路径，题目落进 index 时统一叫 TMUA_MOCK
const DATABASES = ['TMUA', 'TMUA Mock', 'MAT', 'SMC', 'ECAA', 'AMC', 'GMAT', 'Addition Resources'];

// 7.5+ Diagnostic 的专用题源（卷二的 SMT 章末题、卷一的野题）。目录名（源侧的顶层库）与它在 index 里的 db 名分开写：
// 这批题的 frontmatter 各自写着 database: TMUA / MAT（决定用哪个选项解析器），
// 而它们在站内属于哪个池子是另一件事——统一落成 DIAG75 并打 diag
const ADDITION_DB = 'Addition Resources';
const DIAG75_DB = 'DIAG75';

// 只开了一部分子目录的库。Addition 底下 Clarkson / Euclid Modification 等
// 用户裁定「先不启用」，这里也得拦一道：sync-bank 不镜像它们只管 data\，
// 而 BANK_PATH 可以直接指到 vault 上试跑，那条路绕过了 sync
const DATABASE_SUBDIRS = { [ADDITION_DB]: ['SMT Skills', '野题'] };
const ROMANS = ['i', 'ii', 'iii', 'iv', 'v', 'vi'];
// 扩到 l：TMUA Mock 实测最多 12 选项（JZMaths SetB-P2-Q18 / SetC-P2-Q20，
// 另有 7 道 10 选项、1 道 9 选项）。MAT / SMC 最多 5 选，括号解析器遇到
// 找不到的标号就停，多几个字母影响不到它们。再往上不预留：
// 题面残留规则（detectCorruption 规则 7）会把超出范围的题大声拦下
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
const IMAGE_DIR_NAMES = new Set(['image', 'images']);

// ---------------- frontmatter / 分节 ----------------

const unquote = (text) => text.trim().replace(/^["']|["']$/g, '');

/**
 * 行内列表 `[a, "b, c"]` 拆条目。逗号在引号里时不算分隔符——
 * 题库里确实有 `"Floor, Ceiling and Fractional Part Functions"` 这种带逗号的标签，
 * 直接 split(',') 会把它劈成两个残条目
 */
function splitInlineList(body) {
  const items = [];
  let current = '';
  let quote = null;
  for (const ch of body) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if ((ch === '"' || ch === "'") && current.trim() === '') {
      // 引号只有出现在条目开头时才是引号：`Vieta's Formulas` 里那个撇号是名字的一部分
      quote = ch;
    } else if (ch === ',') {
      items.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  items.push(current);
  return items.map((item) => item.trim()).filter(Boolean);
}

/** 数组字段的读法：没标过的题这个键要么缺席、要么是空标量，一律当空列表 */
function listField(data, key) {
  const value = data[key];
  return Array.isArray(value) ? value : [];
}

/**
 * 只取需要的几个字段，避免为此引入 YAML 依赖。
 *
 * 标量一律留成字符串；topics / subtopics 这类列表两种写法都要认——题库里
 * 行内 `topics: [A, B]` 与块状 `topics:` 换行 `  - A` 是并存的（各占一半），
 * 只认行内那种会把块状的题当成没打标。
 */
function parseFrontmatter(raw) {
  const m = raw.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return { data: {}, body: raw };
  const data = {};
  let listKey = null; // 上一个「冒号后面空着」的键，块状列表的项挂到它名下
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s*-\s+(.+)$/);
    if (item && listKey) {
      const value = unquote(item[1]);
      if (value) (data[listKey] ||= []).push(value);
      continue;
    }
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!kv) {
      // 空行和注释行在 YAML 里不打断列表，这里也不能打断：题库是在 Obsidian 里
      // 手编的，`topics:` 和第一个 `- x` 之间夹一个空行很常见，断了就等于
      // 整条标签静默丢失（丢失方向是「变成未打标」，题会照常出现，不会被错杀）
      if (line.trim() !== '' && !/^\s*#/.test(line)) listKey = null;
      continue;
    }
    const rest = kv[2].trim();
    const inline = rest.match(/^\[(.*)\]$/);
    if (inline) {
      data[kv[1]] = splitInlineList(inline[1]);
      listKey = null;
      continue;
    }
    // 冒号后面空着的键既可能是块状列表的开头，也可能只是个空标量。
    // 先按空标量记下，真有 `- x` 跟上来时再就地改写成数组——这样所有
    // 标量字段的读法都跟以前一字不差
    data[kv[1]] = unquote(rest);
    listKey = rest === '' ? kv[1] : null;
  }
  return { data, body: raw.slice(m[0].length) };
}

function parseSections(raw) {
  raw = raw.replace(/\r\n/g, '\n');
  const result = {};
  for (const block of raw.split(/\n(?=## )/)) {
    const m = block.match(/^## (.+?)\n([\s\S]*)$/);
    if (!m) continue;
    const title = m[1].trim();
    let body = m[2].trim();
    if (title === '备注') {
      let noteBody = '';
      for (const sub of body.split(/\n(?=### )/)) {
        const sm = sub.match(/^### (.+?)\n([\s\S]*)$/);
        if (sm) result[sm[1].trim()] = sm[2].trim();
        else noteBody += sub;
      }
      if (noteBody.trim()) result['备注'] = noteBody.trim();
    } else {
      if (title === 'TeX') body = body.replace(/^```(?:tex)?\n?/, '').replace(/\n?```$/, '').trim();
      result[title] = body;
    }
  }
  return result;
}

// ---------------- 答案与选项解析（原 lib\exam.ts 逻辑） ----------------

/** `## 答案` 原文 → 归一化 label；非选择题答案返回 null */
function normalizeAnswer(raw) {
  if (!raw) return null;
  const m = raw.trim().match(/^[($（【[]*\s*([A-Za-z]+)\s*[)$）】\].]*$/);
  if (!m) return null;
  const token = m[1];
  // 这里只把 token 拣出来；单个 i 到底是字母 I 还是罗马数字 i，不在这儿猜——
  // 交给选项自己的标号去定（见下方的答案规范化）
  if (/^[A-La-l]$/.test(token)) return token.toUpperCase();
  if (ROMANS.includes(token.toLowerCase())) return token.toLowerCase();
  return null;
}

/** 只含一张图片引用（图形选项题的选项内容） */
const IMAGE_ONLY = /^(?:!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\))$/;

/**
 * TMUA：$$\mathbf{A} \quad …$$ 独立公式块，一块一选项。
 *
 * 图形选项题（如 Spec-P2-Q10）的写法是空选项块后紧跟图片：
 *     $$\mathbf{A} \quad$$
 *     ![[Image/xxx-fig1.jpg]]
 * 这时图片才是选项内容。早期版本只取块内文本，导致 6 个选项全是空的、
 * 图片全留在题面里，谁也分不清哪张图对应哪个选项。
 */
function parseTmuaChoices(statement) {
  const re = /\$\$\s*\\mathbf\s*\{?\s*([A-L])\s*\}?\s*(?:\\quad|\\;|\\ )?\s*([\s\S]*?)\$\$\s*/g;
  const blocks = [];
  let m;
  while ((m = re.exec(statement)) !== null) {
    blocks.push({ label: m[1], body: m[2].trim(), start: m.index, end: re.lastIndex });
  }
  if (blocks.length < 3) return null;

  const choices = [];
  const cut = []; // 要从题面里移除的区间
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    cut.push([b.start, b.end]);
    const gapEnd = i + 1 < blocks.length ? blocks[i + 1].start : statement.length;
    const gapRaw = statement.slice(b.end, gapEnd);
    if (!b.body && IMAGE_ONLY.test(gapRaw.trim())) {
      choices.push({ label: b.label, text: gapRaw.trim() });
      cut.push([b.end, gapEnd]);
    } else {
      choices.push({ label: b.label, text: `$${b.body}$` });
    }
  }

  cut.sort((a, b) => a[0] - b[0]);
  let cleaned = '';
  let pos = 0;
  for (const [s, e] of cut) {
    if (s > pos) cleaned += statement.slice(pos, s);
    pos = Math.max(pos, e);
  }
  cleaned += statement.slice(pos);
  cleaned = cleaned.trim();
  if (!cleaned) return null;
  return { cleaned, choices };
}

/**
 * MAT：(a)…(e) 或老卷 (i)…(iv)，行内/换行混排都有。
 *
 * 最后一个选项在遇到空行时就结束，不能一路吃到题面末尾——MAT 常在选项之后
 * 另起一段补充说明（`[Note that ...]` / `[Hint: ...]`），那属于题目。
 * 早期版本把它并进了最后一个选项，于是 (e) 会显示成
 * “$4.$ [Note that $|x|$ is equal to ...]”。
 */
function parseParenChoices(statement, labels) {
  // 首个标号必须另起一行：MAT 题面里常有 `I (a) = \int ...` 这种公式，
  // 直接 indexOf('(a)') 会命中公式内部，把题面从公式中间截断。
  // 后续标号不作此要求——老卷的选项常常一行内排开 `(a) …, (b) …, (c) …`。
  const firstRe = new RegExp(`^[ \\t]*\\(${labels[0]}\\)`, 'm');
  const firstMatch = firstRe.exec(statement);
  if (!firstMatch) return null;

  const positions = [{ lab: labels[0], idx: firstMatch.index + firstMatch[0].indexOf('(') }];
  let from = positions[0].idx + labels[0].length + 2;
  for (const lab of labels.slice(1)) {
    const idx = statement.indexOf(`(${lab})`, from);
    if (idx === -1) break;
    positions.push({ lab, idx });
    from = idx + lab.length + 2;
  }
  if (positions.length < 3) return null;

  const head = statement.slice(0, positions[0].idx).trim();
  if (!head) return null;

  // 最后一个选项到「下一个空行」为止，之后的内容退回题面
  const lastStart = positions[positions.length - 1].idx;
  const tailBreak = statement.slice(lastStart).search(/\r?\n[ \t]*\r?\n/);
  const lastEnd = tailBreak === -1 ? statement.length : lastStart + tailBreak;
  const trailer = statement.slice(lastEnd).trim();

  const choices = positions.map((p, k) => {
    const start = p.idx + p.lab.length + 2;
    const end = k + 1 < positions.length ? positions[k + 1].idx : lastEnd;
    return { label: p.lab, text: statement.slice(start, end).trim().replace(/[;,]\s*$/, '') };
  });
  if (choices.some((c) => !c.text)) return null;

  const cleaned = trailer ? `${head}\n\n${trailer}` : head;
  return { cleaned, choices };
}

/** SMC：单行 `A … $\qquad$ B … $\qquad$ …` */
function parseSmcChoices(statement) {
  const lines = statement.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (!/^A\s/.test(line)) continue;
    const parts = line.split(/\s*\$\\qquad\$\s*/);
    if (parts.length < 3) continue;
    const choices = [];
    let ok = true;
    for (let k = 0; k < parts.length; k++) {
      const pm = parts[k].trim().match(/^([A-L])\s+([\s\S]+)$/);
      if (!pm || pm[1] !== String.fromCharCode(65 + k)) { ok = false; break; }
      choices.push({ label: pm[1], text: pm[2].trim() });
    }
    if (!ok) continue;
    const cleaned = [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n').trim();
    if (!cleaned) return null;
    return { cleaned, choices };
  }
  return null;
}

/** 兜底：选项留在题面（表格式等），按钮只显字母 */
function inlineFallback(statement, answer, maxLabels) {
  if (!/^[A-L]$/.test(answer)) return null;
  const need = Math.max(maxLabels, answer.charCodeAt(0) - 64);
  return {
    cleaned: statement,
    choices: Array.from({ length: need }, (_, k) => ({ label: String.fromCharCode(65 + k), text: '' })),
  };
}

// ---------------- 源数据缺陷的修复与拦截 ----------------
//
// 题库 md 是从 PDF 转换来的，MAT/TMUA 有一批转换损坏（SMC 未见）。分三种处理：
//   能修的修（尾注错位、图形选项）、修不了的拦掉（题干被吞、选项残缺）。

/** 归一化后的内容长度，用于比较选项长短 */
function contentLen(text) {
  return text.replace(/^\$+|\$+$/g, '').replace(/\s+/g, '').length;
}

/** 期望的首个标号：A / a / i */
function expectedLabels(labels, n) {
  return labels.slice(0, n);
}

/**
 * 拦截：判断这道题是否已被源数据损坏到不能用。
 * 返回原因字符串；null 表示通过。
 */
/**
 * 整句陈述型干扰项（如 "x cannot be determined from the given information"）。
 *
 * 它天生就比旁边那些数值选项长很多，那是题目本来的样子，不是吞了题干。
 * 真被吞进来的题干会留下痕迹：问号，或者规则 6 那种「自己的标号 + 取值」。
 * 两样都没有、且正文几乎全包在 \text{} 里的，就只是个长选项。
 */
function isProseDistractor(choice) {
  const label = choice.label.toUpperCase();
  const textSpan = /\\text\s*\{[^}]*\}/g;
  const stemTrace =
    /[?？]/.test(choice.text) ||
    new RegExp('\\\\text\\{[^}]*\\b' + label + '\\s+-?[\\d.]').test(choice.text);
  if (stemTrace) return false;
  // 去掉 \text{…} 后基本不剩什么，说明整项就是一句话，而不是题干掺着公式。
  // 句子中间夹一小段公式的（「…guarantees the deduction of} f(x) \text{.}」）
  // 也算：剩余部分不到整项的两成
  const rest = contentLen(choice.text.replace(textSpan, ''));
  return rest <= 3 || rest <= contentLen(choice.text) * 0.2;
}

function detectCorruption(parsed, database) {
  const { choices, cleaned } = parsed;

  // 1. 标号不连续：某个选项块在转换时丢了（如 TMUA 23-P2-Q14 缺 E，标号成了 A B C D F）
  const labs = choices.map((c) => c.label);
  const family = /^[A-L]$/.test(labs[0])
    ? LETTERS.map((l) => l.toUpperCase())
    : ROMANS.includes(labs[0])
      ? ROMANS
      : LETTERS;
  const want = expectedLabels(family, labs.length);
  if (labs.join(',').toLowerCase() !== want.join(',').toLowerCase()) {
    return `选项标号不连续：${labs.join(' ')}`;
  }

  // 2. 选项里出现 $$ 独立公式块 —— 选项是行内片段，出现块级公式必然是别处的内容混了进来
  const bad = choices.find((c) => /\$\$/.test(c.text));
  if (bad) return `选项 ${bad.label} 内含 $$ 公式块，疑似混入其它内容`;

  // 3. 题面 $$ 数量为奇数：公式块未闭合，说明题面从公式中间被截断
  if (((cleaned.match(/\$\$/g) || []).length) % 2 === 1) {
    return '题面存在未闭合的 $$ 公式块';
  }

  // 4. 空选项（图形选项已在解析阶段接上图片，到这里还空就是真的没内容）
  const empty = choices.find((c) => !contentLen(c.text));
  if (empty) return `选项 ${empty.label} 无内容`;

  // 5. 题干被吞进某一个选项：该选项相对「第二长的选项」仍然畸长。
  //    比第二长而不是比中位数：TMUA 常有整句陈述型选项，五个都长是正常的，
  //    只有当某一个把其余全甩开时才说明它吞了题干。
  const lens = choices.map((c) => contentLen(c.text));
  const sorted = [...lens].sort((a, b) => b - a);
  const [max, second] = sorted;
  // ECAA 经常把最后一个干扰项写成整句文字，不能用旧 OCR 题库的长度比规则判断。
  if (database !== 'ECAA' && max >= 40 && second > 0 && max / second >= 5) {
    const longest = choices[lens.indexOf(max)];
    if (!isProseDistractor(longest)) {
      return `选项 ${longest.label} 畸长（${max} 字符，第二长仅 ${second}），疑似吞掉了题干`;
    }
  }

  // 6. 转换时把「题干问句 + 选项标号 + 该选项的值」整串塞进了第一个选项，例如
  //      A = "\text{... What is the value of p+8q? A 6}"   （20-P1-Q5）
  //      A = "\text{real number. Find the ...} x^2-px+6 \text{A -3}" （21-P1-Q12）
  //    特征是选项正文里又出现了一次「自己的标号 + 数值」。
  //    注意不能用「题面没有句末标点」来判：TMUA 题面经常以列表项或条件式收尾，那是正常的。
  const self = choices[0];
  const selfLabel = self.label.toUpperCase();
  if (new RegExp(`\\\\text\\{[^}]*\\b${selfLabel}\\s+-?[\\d.]`).test(self.text)) {
    return `选项 ${self.label} 正文里重复出现了自己的标号与取值，疑似整段题干被并入`;
  }


  // 7. 题面里残留了「下一个标号」的选项块：选项比解析器认得多
  //    （如将来冒出 13 个选项的题，而解析器只扩到 L）。只查
  //    “恰好是下一个标号”的块，避免误伤 $$\mathbf{M}=...$$ 这种矩阵记号
  const lastLabel = labs[labs.length - 1].toUpperCase();
  if (/^[A-Z]$/.test(lastLabel)) {
    const nextLabel = String.fromCharCode(lastLabel.charCodeAt(0) + 1);
    const residue = new RegExp(
      String.raw`\$\$\s*\\mathbf\s*\{?\s*` +
      nextLabel +
      String.raw`\s*\}?\s*(?:\\quad|\\;|\\ )`,
    );
    if (residue.test(cleaned)) {
      return `题面里残留了选项 ${nextLabel} 的块，选项数超出解析器范围`;
    }
  }

  return null;
}

/**
 * 选项格式家族：决定用哪个解析器、哪套损坏判据。
 *
 * 和「题目属于哪个池子」是两件事。TMUA Mock 已经是源里的独立顶层库，
 * 但题目仍是照 TMUA 体例写的（$$\mathbf{A} \quad …$$ 公式块），
 * 格式上就该当 TMUA 认。不映射的话哪个分支都不匹配，整库会掉进
 * inlineFallback——选项按钮只剩字母，题面里还留着一整串原文
 */
function choiceFormat(sourceDatabase, data) {
  if (sourceDatabase === 'TMUA Mock') return 'TMUA';
  // Addition 是个混装目录：同一个 SMT Skills 里 TMUA style（$$\mathbf{A} \quad …$$）
  // 与 MAT style（(a)…(e) 括号行）并存，体例只能按每题自己的 database 字段定。
  // 按所在顶层目录定的话，56 道 MAT style 会被喂给 TMUA 解析器，
  // 全库掉进 inlineFallback——选项按钮只剩字母、括号选项还原样留在题面里
  if (sourceDatabase === ADDITION_DB) return String(data.database || '') === 'MAT' ? 'MAT' : 'TMUA';
  return sourceDatabase;
}

function parseChoicesFor(database, statement, answer) {
  let parsed = null;
  // GMAT 由 scripts\convert-gmat.mjs 生成，选项统一写成 TMUA 的 $$\mathbf{X} \quad …$$ 块
  if (database === 'TMUA' || database === 'ECAA' || database === 'GMAT') parsed = parseTmuaChoices(statement);
  else if (database === 'MAT') parsed = parseParenChoices(statement, LETTERS) ?? parseParenChoices(statement, ROMANS);
  else if (database === 'SMC') parsed = parseSmcChoices(statement) ?? parseParenChoices(statement, LETTERS);
  if (parsed) return { ...parsed, optionsInline: false };
  const fallback = inlineFallback(statement, answer, database === 'TMUA' || database === 'ECAA' ? 8 : 5);
  return fallback ? { ...fallback, optionsInline: true } : null;
}

// ---------------- 扫盘 ----------------

function listQuestionFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let stat;
    try { stat = fs.statSync(full); } catch { continue; }
    if (stat.isDirectory()) {
      if (name.startsWith('.') || IMAGE_DIR_NAMES.has(name.toLowerCase())) continue;
      listQuestionFiles(full, out);
    } else if (name.endsWith('.md') && !name.endsWith('.bak')) {
      out.push(full);
    }
  }
  return out;
}

/** 题面里引用到的图片文件名 */
function referencedImages(text) {
  const names = new Set();
  const re1 = /!\[\[(?:Image|images)\/([^\]|]+?)(?:\|\d+)?\]\]/g;
  const re2 = /!\[[^\]]*\]\((?:Image|images)\/([^)]+)\)/g;
  let m;
  while ((m = re1.exec(text)) !== null) names.add(path.basename(m[1].trim()));
  while ((m = re2.exec(text)) !== null) names.add(path.basename(m[1].trim()));
  return names;
}

function isHiddenQuestion(database, data) {
  const year = Number(data.year) || 0;
  const id = String(data.id || '');

  if (database === 'TMUA_MOCK' || database === 'AMC') return true;

  if (database === 'TMUA') {
    const isSpecimen = id.startsWith('Spec-');
    return !isSpecimen && !(year >= 2016 && year <= 2023);
  }

  if (database === 'MAT') return !(year >= 2007 && year <= 2023);
  return false;
}

// ---------------- 密卷（05 Sealed Papers）----------------
// 用户 2026-10-08：「限时开放一下 MAT/TMUA 2024/2025 密卷内容」。密卷 = TMUA 与 MAT 里
// year 为 2024、2025 的题，按年份规则认，和 isHiddenQuestion 同一处、同一种判据。
// 这批题照旧也是 hidden（9.0 Trivial 里照常有它们）；sealed 只是另一道门的标记：
// 密卷区在开放窗口内、输对密码后从这里取池子（窗口与密码在 src/lib/sealed.ts）。
//
// database 是 index 里的库名（indexDatabase 之后）：TMUA_MOCK 不是 TMUA，
// DIAG75（frontmatter 写着 TMUA / MAT 的诊断题源）也不是——两者都不进密卷
const SEALED_DATABASES = new Set(['TMUA', 'MAT']);
const SEALED_YEARS = new Set([2024, 2025]);

function isSealedQuestion(database, data) {
  return SEALED_DATABASES.has(database) && SEALED_YEARS.has(Number(data.year) || 0);
}

// ---------------- 诊断集 ----------------
// Diagnostic 的卷（diag.json）由 scripts\diag75-papers.mjs 组：7.5+ 单卷 10 题、
// 两次机会各一卷。GMAT 两卷制 2026-09 下线，它那套「按 level 奇偶拆卷」的逻辑随之删除——
// GMAT 的单题 JSON 与 index 条目照常产出（已经绑进复烤区的人还要看），只是不再组卷。

/**
 * 诊断集：入 index 但另作一池，体例同 hidden，不进任何练习池、不计 365。
 * DIAG75 是 7.5+ Diagnostic 的专用题源；GMAT 是下线了的旧诊断，单题留给复烤区
 */
function isDiagnosticQuestion(database) {
  return database === 'GMAT' || database === DIAG75_DB;
}

/**
 * 复核闸：Addition 这批题的答案多数取自书后解答、尚未独立复核，用户裁定
 * 「先选复核正确的题入库」。vault 侧给复核通过的题在 frontmatter 加
 * `answer_verified: true`，没有这一行或值不是 true 的整题不收。
 *
 * parseFrontmatter 不解析 YAML 标量类型，`true` 读出来是字符串 'true'；
 * 大小写与引号都已被 unquote / 这里的 toLowerCase 吸收掉。
 * 这道闸**只对 Addition 生效**——别的库里若有人写了这个字段，一律不受影响。
 */
function needsAnswerVerified(sourceDatabase) {
  return sourceDatabase === ADDITION_DB;
}

function isAnswerVerified(data) {
  return String(data.answer_verified ?? '').trim().toLowerCase() === 'true';
}

/**
 * 题头显示的卷号。Mock 的 frontmatter 统一写 `paper: TMUA Mock`，
 * 卷名和 P1/P2 只在 id 里（JZMaths_SetE-Mock-P2-Q14）——不拆出来，
 * 考试页只能显示「TMUA Mock · Q14」，学生对不出自己在做哪套卷
 */
function paperLabel(db, data) {
  const paper = String(data.paper || '');
  if (db !== 'TMUA_MOCK') return paper;
  const m = String(data.id || '').match(/^(.+?)-Mock(?:-P(\d+))?-Q/);
  if (!m) return paper;
  return `TMUA Mock ${m[1]}${m[2] ? ` P${m[2]}` : ''}`;
}

/**
 * 展示用的卷号全名，与考试页题头的 sourceLabel 同一条规则：
 * paper 里已经写了年份就不重复拼（「ECAA 2021 Section 1 Part B」不该变成
 * 「… Part B 2021」），没写才补上。卷面进度墙的分卷粒度就是这个字符串。
 */
function fullPaperLabel(paper, year) {
  if (!year || paper.includes(String(year))) return paper;
  return `${paper} ${year}`;
}

function indexDatabase(sourceDatabase, filePath, data) {
  // 整个目录归 7.5+ Diagnostic 的备用池。刻意**不**看题目自己的 database 字段：
  // 那个字段说的是「按谁的体例写的」（TMUA / MAT style），不是「属于哪个池子」。
  // 认它的话这批题会混进 TMUA / MAT 的经典抽题池
  if (sourceDatabase === ADDITION_DB) return DIAG75_DB;
  // 独立顶层库，整库都是 mock
  if (sourceDatabase === 'TMUA Mock') return 'TMUA_MOCK';
  if (sourceDatabase !== 'TMUA') return sourceDatabase;

  // TMUA/ 下的兜底：mock 曾经嵌在 TMUA/Mock 里，题库源已改成顶层库，
  // 但认 paper 这一条留着——判据是题目自己写的，不受目录怎么摆布
  const relativeParts = path.relative(path.join(BANK, 'TMUA'), filePath).split(path.sep);
  const isMock = relativeParts[0] === 'Mock' || String(data.paper || '') === 'TMUA Mock';
  return isMock ? 'TMUA_MOCK' : 'TMUA';
}

// ---------------- 逻辑推理题的判定 ----------------
//
// 认的是题库自己的知识点打标，不是卷别。曾经拿 TMUA Paper 2 整卷当代理，
// 实测下来精确率只有 57%：P2 的 180 题里只有 103 题真的标了逻辑，
// 而 P1 里另有 15 道逻辑题会被漏掉——整卷和知识点根本不是一回事。

const LOGIC_TOPIC = 'logic and proof';
const LOGIC_SUBTOPIC = 'logic';

/**
 * 逻辑推理题 = topics 里有 `Logic and Proof`，**或** subtopics 里正好是 `Logic`。
 *
 * 两套词汇是打标历史留下的，覆盖的题并不重合（交集只占并集的一半），
 * 所以取并集，两边都得认。topics 用包含匹配，好接住往后可能出现的
 * `Logic and Proof (…)`；subtopics 用精确匹配，免得把 `Logical Puzzles`
 * 这类尚未出现的标签一并吞掉——这个开关只该排除确定是逻辑题的题。
 */
function isLogicQuestion(data) {
  if (listField(data, 'topics').some((topic) => topic.toLowerCase().includes(LOGIC_TOPIC))) {
    return true;
  }
  return listField(data, 'subtopics').some((sub) => sub.toLowerCase() === LOGIC_SUBTOPIC);
}

/**
 * 这道题整理过知识点没有。打标覆盖率在各库之间差得极远（SMC 全标完，
 * 而 MAT 只有个位数百分比），面板上要如实交代这个开关能管到多少题，
 * 所以「有没有标过」本身也得进索引——没标过的题只能算「不知道」，
 * 不能当成「已确认不是逻辑题」。
 */
function hasTopicTags(data) {
  return listField(data, 'topics').length > 0 || listField(data, 'subtopics').length > 0;
}

// ---------------- 知识点倒排（topics.json） ----------------
//
// 进度面板的「知识点弱项」要按知识点聚合用户的对错，得有一张
// 知识点 → qid 的倒排表。它单独落一个文件，不进 index.json：
// index 每次冷启动都要下载，而这份数据只有打开进度面板才用得到。

/** 12 词规范表。顺序即站内展示顺序的默认序（弱项图另按正确率排） */
const TOPIC_VOCAB = [
  'Algebra',
  'Geometry',
  'Logic and Proof',
  'Number Theory',
  'Function',
  'Combinatorics',
  'Misc Pure',
  'Calculus',
  'Trigonometry',
  'Sequences and Series',
  'Polynomial',
  'Probability',
];

/**
 * 同一个知识点在题库里有好几种写法，全是历史打标口径不一留下的。
 * 键一律小写，比对前先把取值也压成小写——大小写差异不该算成新词。
 */
const TOPIC_ALIASES = {
  'algebra (basic)': 'Algebra',
  'algebra (function)': 'Function',
  'algebra (polynomial)': 'Polynomial',
  'mis pure': 'Misc Pure',
  'miscellaneous pure': 'Misc Pure',
  'statistical theory': 'Probability',
};

const TOPIC_CANONICAL = new Map(TOPIC_VOCAB.map((name) => [name.toLowerCase(), name]));

// ---------------- 卷面清单（papers.json） ----------------
//
// 进度面板的「卷面进度」墙要按卷统计「这套卷我做过几题」，得有一张
// 卷 → qid 的清单。和 topics.json 一样单独落一个文件、不进 index.json：
// index 每次冷启动都要下载，而这份数据只有打开进度面板才用得到。
//
// diag（诊断集）整库不收：诊断题全程不显示对错，连「做过几题」
// 都不该经这面墙露出来。
//
// reserved（7.5+ 卷里落在经典区的那两道）照收：它们是真题卷的一部分，
// 清单保持与卷面一致；墙上的分母由前端按「够得着的题」求交时扣掉（reachableIndex），
// 于是那两套卷不用它们也能做满。

/** 墙上按库分组的顺序，与 lib/exam.ts 的 EXAM_DATABASES 同序 */
const PAPER_DB_ORDER = ['TMUA', 'TMUA_MOCK', 'MAT', 'SMC', 'ECAA', 'AMC'];

/** 规范名或 null（词表外） */
function canonicalTopic(raw) {
  const key = String(raw).trim().toLowerCase();
  return TOPIC_CANONICAL.get(key) || TOPIC_ALIASES[key] || null;
}

/**
 * 一道题归并后的知识点。topics 字段本身走 parseFrontmatter，行内与块状
 * 两种写法都已经认得（行内那 200 条全在 TMUA Mock）。
 *
 * 词表外的取值**丢弃并记账**：站内现在应当一个都没有，真冒出来就是打标侧
 * 引入了新词的信号，构建日志得当场报出来，不能静默吞掉。
 */
function canonicalTopics(data, unknown, where) {
  const out = [];
  for (const raw of listField(data, 'topics')) {
    const name = canonicalTopic(raw);
    if (!name) {
      const key = String(raw).trim();
      const seen = unknown.get(key) || { count: 0, sample: where };
      seen.count++;
      unknown.set(key, seen);
      continue;
    }
    // 归并之后可能撞同一个规范名（一题既标了 Algebra 又标了 Algebra (Basic)），去重
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

// ---------------- 主流程 ----------------

function main() {
  if (!fs.existsSync(BANK)) {
    console.error(`[build-data] 找不到题库目录：${BANK}`);
    process.exit(1);
  }

  // 卷一的清单先认出来：环境变量配错了就该在扫盘之前当场炸（见 paper1FromEnv）
  let diag75Paper1;
  try {
    diag75Paper1 = paper1FromEnv(process.env.DIAG75_PAPER1);
  } catch (e) {
    console.error(`[build-data] ${e.message}`);
    process.exit(1);
  }
  // 被覆盖就当场说出来：这个开关只给测试用，生产构建的日志里冒出这一行就是配错了
  if (process.env.DIAG75_PAPER1 !== undefined) {
    console.log(
      `[build-data] ⚠ 卷一被 DIAG75_PAPER1 覆盖（仅测试用）：` +
        (diag75Paper1 ? diag75Paper1.join(',') : 'off，本次不出 7.5+ 的卷'),
    );
  }

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'q'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });

  const index = [];
  const seen = new Map();
  const wantedImages = new Set();
  const corrupted = [];
  // 7.5+ 卷二的候选：index 里 DIAG75 那批题的 { qid, id }（id 认章节，见 selectPaper2）
  const diag75Pool = [];
  // 知识点倒排与按库覆盖。只收进了 index 的题——判不了分的题在前端根本不存在，
  // 收进来只会让分母对不上，「练这类题」还会抽到取不回来的 qid
  const topicQids = new Map();
  const topicCoverage = {};
  const unknownTopics = new Map();
  // 卷面清单：键是「库 + 展示用卷号」，粒度就是题头上写的那一行
  const papers = new Map();
  let inlineCount = 0;
  const skipped = { unreadable: 0, noQid: 0, duplicate: 0, unverified: 0, noStatement: 0, todo: 0, badAnswer: 0, noChoices: 0, answerMismatch: 0, corrupted: 0 };
  // 同一份跳过还按「库/子目录」记一遍。总数说明不了任何事——badAnswer 两百多题
  // 摊在哪几套卷上，刷新题库时得当场看见，否则没法挑出该去补答案的那一卷
  const skippedByDir = new Map();
  const skip = (reason, filePath) => {
    skipped[reason]++;
    const parts = path.relative(BANK, path.dirname(filePath)).split(path.sep).filter(Boolean);
    const dir = parts.slice(0, 2).join('/');
    const row = skippedByDir.get(dir) || {};
    row[reason] = (row[reason] || 0) + 1;
    skippedByDir.set(dir, row);
  };

  for (const sourceDb of DATABASES) {
    // 没登记过子目录白名单的库照旧整库扫；登记过的只扫白名单里那几个
    const roots = (DATABASE_SUBDIRS[sourceDb] || ['']).map((sub) => path.join(BANK, sourceDb, sub));
    const files = [];
    for (const root of roots) listQuestionFiles(root, files);
    for (const filePath of files) {
      let raw;
      // 读不出来的文件绝不能静默吞掉：权限、文件被占用、坏扇区、符号链接断了，
      // 都会走到这里。原先是裸 continue，一整批题凭空消失时日志里连个痕迹都没有
      try { raw = fs.readFileSync(filePath, 'utf-8'); } catch (e) {
        skip('unreadable', filePath);
        console.warn(`[build-data] 读不出来，跳过：${path.relative(ROOT, filePath)}（${e.code || e.message}）`);
        continue;
      }
      const { data, body } = parseFrontmatter(raw);
      if (!data.qid) { skip('noQid', filePath); continue; }

      // 历年真题重排出来的题（MAT Specimen 两卷 32 题里就有 26 道），题库侧打了
      // tags: [重复题]。整题不入池——它和被重排的那道题同时在池里，抽题时
      // 等于把同一道题发两遍。精确匹配整个标签，「重复题目」之类不算。
      // 不逐题 warn：这是永久状态不是待办（跟 TODO( 不一样），逐目录那张表
      // 报出 `MAT/Specimen duplicate 26` 就够审了
      if (listField(data, 'tags').includes('重复题')) {
        skip('duplicate', filePath);
        continue;
      }

      // 复核闸（只对 Addition 生效，见 needsAnswerVerified）：没复核过的题
      // 整题不收——不进 index、不产单题 JSON、引用的图也不跟着复制进来
      if (needsAnswerVerified(sourceDb) && !isAnswerVerified(data)) {
        skip('unverified', filePath);
        continue;
      }
      const db = indexDatabase(sourceDb, filePath, data);

      const sections = parseSections(body);
      const statement = sections['题目'];
      if (!statement) { skip('noStatement', filePath); continue; }

      // 正文任何位置出现 TODO(…) 标记（如「TODO(待校对):」）即整题不上站：
      // 回忆卷里这类题的题干或选项存疑，校对完把标记删掉，sync 后自动上架
      // （用户裁定 2026-08-23）。带括号是为了不误伤英文题面里理论上可能出现的裸词
      if (body.includes('TODO(')) { skip('todo', filePath); console.warn(`[build-data] 待校对，暂不上站：${path.relative(ROOT, filePath)}`); continue; }

      const answer = normalizeAnswer(sections['答案']);
      if (!answer) { skip('badAnswer', filePath); continue; }

      const format = choiceFormat(sourceDb, data);
      let parsed = parseChoicesFor(format, statement, answer);
      if (!parsed) { skip('noChoices', filePath); continue; }
      // 答案的体例以选项自己的标号为准：同一个 "i"，在 9 选项的 TMUA 题里是
      // 字母 I，在 MAT 老卷里是罗马数字 i。拿选项反查就不用猜，
      // 也不会把罗马标号的题写成大写 I
      const matched = parsed.choices.find(
        (c) => c.label.toLowerCase() === answer.toLowerCase(),
      );
      if (!matched) {
        skip('answerMismatch', filePath);
        continue;
      }

      // 拦截源数据损坏的题（只拦不改；修是人工去改 data\ 下的 md 源文件）
      if (!parsed.optionsInline) {
        const corruption = detectCorruption(parsed, format);
        if (corruption) {
          corrupted.push({ db, id: String(data.id || ''), file: path.relative(ROOT, filePath), reason: corruption });
          skip('corrupted', filePath);
          continue;
        }
      } else {
        inlineCount++;
      }

      const qid = Number(data.qid);
      if (seen.has(qid)) {
        console.warn(`[build-data] qid 重复，跳过：${qid}\n  已用 ${seen.get(qid)}\n  忽略 ${filePath}`);
        continue;
      }
      seen.set(qid, filePath);

      const solution = sections['解析'] || '';
      for (const n of referencedImages(statement)) wantedImages.add(n);
      for (const n of referencedImages(solution)) wantedImages.add(n);

      const paper = paperLabel(db, data);
      const year = Number(data.year) || 0;

      fs.writeFileSync(
        path.join(OUT, 'q', `${qid}.json`),
        JSON.stringify({
          qid,
          id: String(data.id || ''),
          paper,
          year,
          number: String(data.number || ''),
          database: db,
          statement: parsed.cleaned,
          choices: parsed.choices,
          optionsInline: parsed.optionsInline,
          answer: matched.label,
          solution,
        })
      );
      const indexEntry = { qid, db };
      if (isHiddenQuestion(db, data)) indexEntry.hidden = true;
      if (isSealedQuestion(db, data)) indexEntry.sealed = true;
      // 两个标记都只在为真时写，和 hidden / diag 同体例：index.json 是每次冷启动
      // 都要下载的，给一千多条全都补一个 false 只是白白撑大它
      if (isLogicQuestion(data)) indexEntry.logic = true;
      if (hasTopicTags(data)) indexEntry.tagged = true;
      // 诊断集：只给 Diagnostic 用，不参与 classic / 9.0 随机抽题池
      if (isDiagnosticQuestion(db)) indexEntry.diag = true;
      // 7.5+ 的 SMT 候选只认 DIAG75：GMAT 下线后一道都不许再进卷，
      // 就算它哪天恰好冒出一个叫 SMT- 的 id
      if (db === DIAG75_DB) diag75Pool.push({ qid, id: String(data.id || '') });
      index.push(indexEntry);

      // 知识点倒排跟着 index.push 走，两者一步不差：coverage 的分母就是
      // 「这个库进了 index 的题数」，前端披露的也正是这个口径。
      // diag（诊断集）结构性排除：今天 GMAT 恰好没打标所以进不来，但「恰好」
      // 不是保证——将来谁给诊断题补了标签，它也绝不能经弱项图这条路露头
      if (!indexEntry.diag) {
        const coverage = (topicCoverage[db] ||= { tagged: 0, total: 0 });
        coverage.total++;
        const topics = canonicalTopics(data, unknownTopics, path.relative(ROOT, filePath));
        if (topics.length > 0) {
          coverage.tagged++;
          for (const name of topics) {
            if (!topicQids.has(name)) topicQids.set(name, []);
            topicQids.get(name).push(qid);
          }
        }

        // 卷面清单同样跟着 index.push 走：墙上那个分母就是「这套卷进了
        // index 的题数」。判不了分的题在前端根本不存在，收进来只会让
        // 「做了 25/30」永远差那几道谁也做不到的题
        const label = fullPaperLabel(paper, year);
        const key = `${db}|${label}`;
        let entry = papers.get(key);
        if (!entry) {
          // hidden 先按 true 起步，遇到任何一道非 hidden 的题就翻回去——
          // 整卷都在扩展池里才算一张「锁着的卷」
          entry = { key, db, label, hidden: true, qids: [] };
          papers.set(key, entry);
        }
        entry.qids.push(qid);
        if (!indexEntry.hidden) entry.hidden = false;
      }
    }
  }

  // 只复制真正被引用到的图片
  let copied = 0;
  const missing = [];
  const pool = new Map();
  for (const db of DATABASES) {
    for (const sub of ['Image', 'image', 'images']) {
      const dir = path.join(BANK, db, sub);
      if (!fs.existsSync(dir)) continue;
      for (const n of fs.readdirSync(dir)) {
        if (!pool.has(n)) pool.set(n, path.join(dir, n));
      }
    }
  }
  for (const name of wantedImages) {
    const src = pool.get(name);
    if (!src) { missing.push(name); continue; }
    fs.copyFileSync(src, path.join(OUT, 'img', name));
    copied++;
  }

  // ---- 7.5+ Diagnostic 的卷（diag.json v2）----
  //
  // 放在 index 落盘之前：reserved 要写进 index 条目。卷一不完整时不产出 diag.json，
  // 构建在最后（理智底线之后）以非零退出——缺一道题的卷不能拿去消耗用户的机会
  const indexByQid = new Map(index.map((entry) => [entry.qid, entry]));
  let diag75Problems = [];
  let diag75Papers = null;
  if (diag75Paper1) {
    diag75Problems = paper1Problems(diag75Paper1, indexByQid);
    if (diag75Problems.length === 0) {
      const compendiumCandidates = DIAG75_COMPENDIUM_SPEC.filter((item) => indexByQid.has(item.qid));
      const p2 = selectPaper2(diag75Pool, new Set(diag75Paper1), DIAG75_PAPER_SIZE, compendiumCandidates);
      const pool = diagnosticPoolQids(diag75Pool, compendiumCandidates, new Set(diag75Paper1));
      const reserved = reservedQids([diag75Paper1], indexByQid);
      // 经典区的考题移出练习抽题池。只打标记不删条目：它们的作答记录照常计入 365，
      // 复烤区也照常取得到题（诊断考过之后要能看答案解析）
      for (const qid of reserved) indexByQid.get(qid).reserved = true;
      diag75Papers = { p1: diag75Paper1, p2, pool, reserved };
    }
  }

  index.sort((a, b) => b.qid - a.qid);
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));

  // 卷定义和加练题池单独落一个小文件，index 形状保持冻结。
  // v2 起是 7.5+ 的卷结构，前端的形状闸认 v 与 exam 两个字段，旧的 v1 一律拒收
  if (diag75Papers) {
    fs.writeFileSync(
      path.join(OUT, 'diag.json'),
      JSON.stringify(diagnosticPapersJson(diag75Papers.p1, diag75Papers.p2, diag75Papers.pool)),
    );
    const smtCount = diag75Pool.filter((item) => item.id.startsWith('SMT-') && !diag75Paper1.includes(item.qid)).length;
    const composition = smtCount < DIAG75_PAPER_SIZE
      ? `已复核 SMT ${smtCount} 道 + Add Prac Compendium ${DIAG75_PAPER_SIZE - smtCount} 道`
      : `已复核 SMT ${smtCount} 道里按章节轮转取`;
    console.log(
      `[build-data] 7.5+ Diagnostic：卷一 ${diag75Papers.p1.length} 道；` +
        (diag75Papers.p2
          ? `卷二 ${diag75Papers.p2.length} 道（${composition}）`
          : `卷二暂不出卷（已复核 SMT 只有 ${smtCount} 道，不足 ${DIAG75_PAPER_SIZE} 道）`),
    );
    if (diag75Papers.pool.length > 0) {
      console.log(`[build-data]   补充题池：${diag75Papers.pool.length} 道`);
    }
    console.log(
      `[build-data]   经典区考题移出练习池（reserved）：${diag75Papers.reserved.join(', ') || '无'}`,
    );
  }
  // DIAG75_PAPER1=off 那种情形不另报：开头那行「卷一被 DIAG75_PAPER1 覆盖」已经说过了

  // 知识点倒排。vocab 给全 12 词（哪怕某个词一道题都没有，它仍是规范表的一部分），
  // byTopic 只列真有题的词。qid 按索引同序（降序），产物与目录遍历顺序无关
  const byTopic = {};
  for (const name of TOPIC_VOCAB) {
    const qids = topicQids.get(name);
    if (qids && qids.length > 0) byTopic[name] = [...qids].sort((a, b) => b - a);
  }
  fs.writeFileSync(
    path.join(OUT, 'topics.json'),
    JSON.stringify({ v: 1, vocab: TOPIC_VOCAB, byTopic, coverage: topicCoverage }),
  );

  // 卷面清单。库按站内的固定顺序，库内按卷里最大的 qid 降序——qid 前几位就是
  // 年份，所以这一下等于「新卷在前」，和 index 的排法是同一个方向。
  // 卷内 qid 同样降序：墙上的分母与 index 一步不差，肉眼比对时也对得上行
  const paperList = [...papers.values()];
  for (const entry of paperList) entry.qids.sort((a, b) => b - a);
  const dbRank = (db) => {
    const rank = PAPER_DB_ORDER.indexOf(db) + 1;
    // 未登记的库大声报出来而不是默默兜底：兜底 rank 相同会破坏
    // paperGroups 的「同库连续」前提，墙上同名分组标题会出现两次
    if (!rank) console.warn(`[build-data] 卷面排序里没登记过的库：${db}，请补进 PAPER_DB_ORDER`);
    return rank || PAPER_DB_ORDER.length + 1;
  };
  paperList.sort((a, b) => dbRank(a.db) - dbRank(b.db) || b.qids[0] - a.qids[0]);

  // 卷面逐库统计先算（还能读到 hidden），再把 hidden 从落盘数据里整个剥掉：
  // 运行时没有任何代码读它（防剧透靠 reachable 求交），留在公开 JSON 里
  // 就是一份零收益的「哪些卷锁着」名单
  const paperStats = {};
  for (const entry of paperList) {
    const row = (paperStats[entry.db] ||= { papers: 0, questions: 0, hidden: 0 });
    row.papers++;
    row.questions += entry.qids.length;
    if (entry.hidden) row.hidden++;
    delete entry.hidden;
  }
  fs.writeFileSync(path.join(OUT, 'papers.json'), JSON.stringify({ v: 1, papers: paperList }));

  const counts = {};
  for (const e of index) counts[e.db] = (counts[e.db] || 0) + 1;

  console.log('[build-data] 可判分题目：', JSON.stringify(counts), '合计', index.length);

  // 密卷池逐库报：窗口一开用户就会按库看到这几个数，刷新题库时得当场核得上
  // 按 SEALED_DATABASES 的固定顺序列（TMUA 在前），不随 index 的排序变
  const sealedCounts = {};
  for (const db of SEALED_DATABASES) sealedCounts[db] = index.filter((e) => e.sealed && e.db === db).length;
  const sealedTotal = Object.values(sealedCounts).reduce((a, b) => a + b, 0);
  console.log('[build-data] 密卷（sealed）：', JSON.stringify(sealedCounts), '合计', sealedTotal);

  // 卷面清单逐库报：卷数、题数、其中锁在 9.0 后面的卷数
  console.log(`[build-data] 卷面清单：${paperList.length} 套卷（不含诊断集）`);
  for (const db of PAPER_DB_ORDER) {
    const row = paperStats[db];
    if (!row) continue;
    console.log(
      `    ${db.padEnd(10)} ${String(row.papers).padStart(3)} 套 / ${String(row.questions).padStart(4)} 题` +
        (row.hidden ? `   其中 ${row.hidden} 套只在 9.0 解锁后可见` : ''),
    );
  }

  // 知识点覆盖同样逐库报：弱项图那行「哪些库还没整理完」读的就是这两个数
  const topicTotals = Object.values(byTopic).reduce((sum, qids) => sum + qids.length, 0);
  const topicTagged = Object.values(topicCoverage).reduce((sum, c) => sum + c.tagged, 0);
  console.log(
    `[build-data] 知识点：${Object.keys(byTopic).length}/${TOPIC_VOCAB.length} 个词有题，` +
      `已打标 ${topicTagged}/${index.length} 题，标签 ${topicTotals} 条`,
  );
  for (const name of TOPIC_VOCAB) {
    const n = byTopic[name]?.length || 0;
    console.log(`    ${name.padEnd(22)} ${String(n).padStart(4)}`);
  }
  for (const db of Object.keys(topicCoverage).sort()) {
    const { tagged, total } = topicCoverage[db];
    const percent = total ? Math.round((tagged / total) * 100) : 0;
    console.log(
      `    ${db.padEnd(10)} 知识点已整理 ${String(tagged).padStart(4)}/${String(total).padEnd(4)} (${percent}%)`,
    );
  }
  // 词表外的取值是打标侧引入新词的信号，只能丢弃、但绝不静默：
  // 站内现在应当零漏网，这几行一旦出现就该有人去处理
  if (unknownTopics.size > 0) {
    console.warn(`[build-data] ⚠ topics 出现 ${unknownTopics.size} 个词表外的取值，已丢弃：`);
    for (const [name, info] of unknownTopics) {
      console.warn(`    "${name}" ×${info.count}（如 ${info.sample}）`);
    }
  }

  // 逐库报打标覆盖：面板上的覆盖率提示读的就是这两个数，构建时先亮出来，
  // 哪个库的打标补上了 / 退化了当场就能看见
  const logicCounts = {};
  const taggedCounts = {};
  for (const e of index) {
    if (e.logic) logicCounts[e.db] = (logicCounts[e.db] || 0) + 1;
    if (e.tagged) taggedCounts[e.db] = (taggedCounts[e.db] || 0) + 1;
  }
  console.log(
    `[build-data] 逻辑推理题（按知识点标签）：合计 ${index.filter((e) => e.logic).length} 题`,
  );
  for (const db of Object.keys(counts).sort()) {
    const tagged = taggedCounts[db] || 0;
    const percent = counts[db] ? Math.round((tagged / counts[db]) * 100) : 0;
    console.log(
      `    ${db.padEnd(10)} 逻辑 ${String(logicCounts[db] || 0).padStart(4)}` +
        `   已打标 ${String(tagged).padStart(4)}/${String(counts[db]).padEnd(4)} (${percent}%)`,
    );
  }
  console.log('[build-data] 跳过：', JSON.stringify(skipped));
  // 逐目录摊开，总数大的排前面：刷新题库时就按这几行去审该补哪一卷
  const dirRows = [...skippedByDir]
    .map(([dir, reasons]) => [dir, reasons, Object.values(reasons).reduce((a, b) => a + b, 0)])
    .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
  const dirWidth = dirRows.reduce((w, [dir]) => Math.max(w, dir.length), 0);
  for (const [dir, reasons] of dirRows) {
    const detail = Object.entries(reasons)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([reason, n]) => `${reason} ${n}`)
      .join('  ');
    console.log(`[build-data]   ${dir.padEnd(dirWidth)}  ${detail}`);
  }
  // 选项解析不出来、退化成「按钮只显字母」的题（选项仍在题面里可读，不影响作答）
  if (inlineCount) console.log(`[build-data] 选项内联（按钮只显字母）：${inlineCount} 题`);
  if (corrupted.length) {
    // 落盘一份清单，方便回头去修题库源文件
    fs.writeFileSync(path.join(OUT, 'corrupted.json'), JSON.stringify(corrupted, null, 2));
    console.log(`[build-data] 源数据损坏被拦下 ${corrupted.length} 题（清单见 public\\exam\\corrupted.json）：`);
    for (const c of corrupted) console.log(`    ${c.db.padEnd(5)} ${c.id.padEnd(14)} ${c.reason}`);
  }
  console.log(`[build-data] 图片：引用 ${wantedImages.size} 张，复制 ${copied} 张`);
  if (missing.length) {
    console.warn(`[build-data] 缺失图片 ${missing.length} 张：${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ' …' : ''}`);
  }

  // 理智底线放在所有日志之后：真触发时上面那几段统计正是排查的第一手材料。
  //
  // 刻意**不**因 corrupted > 0 失败——有缺陷的题就是要静默 hid 掉（用户裁定），
  // 拿它拦部署等于让一道坏题掐住整个站。这道闸只管一件事：产物是不是空的。
  // 空索引不认 MIN_GRADEABLE 的豁免：一道题都判不了的站点没有任何场景需要它
  if (index.length === 0 || index.length < MIN_GRADEABLE) {
    console.error(
      `\n[build-data] ✗ 可判分题目只有 ${index.length} 道，低于底线 ${MIN_GRADEABLE}，拒绝产出这份索引。\n` +
        `    题库目录：${BANK}\n` +
        `    多半是题库目录配错、sync 没跑完，或者源盘没挂上。\n` +
        `    确认题库确实缩到这个规模，再用 MIN_GRADEABLE 调低底线。`,
    );
    process.exit(1);
  }

  // 7.5+ 卷一的闸排在理智底线之后：题库整个空掉时，先看见的该是那一条。
  // 卷一是写死的 10 道，缺一道就开不了考——不产出 diag.json、构建非零退出，
  // 而不是让前端拿着一份残卷去消耗用户的机会
  if (diag75Problems.length > 0) {
    console.error(
      `\n[build-data] ✗ 7.5+ Diagnostic 卷一不完整，拒绝产出 diag.json：\n` +
        diag75Problems.map((problem) => `    ${problem}`).join('\n') +
        `\n    卷一的清单在 scripts\\diag75-papers.mjs。把题补回题库（或修到能判分）再构建。`,
    );
    process.exit(1);
  }
}

main();
