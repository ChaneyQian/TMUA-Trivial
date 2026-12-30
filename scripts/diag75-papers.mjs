// 7.5+ Diagnostic 的组卷（构建期）。
//
// 纯函数：不读盘、不写盘、不看环境变量以外的任何东西。build-data.mjs 调它产出
// public\exam\diag.json，测试直接 import 它验证组卷规则。
//
// 规则（用户 2026-09-28 拍板，Design §21 / §22 P8-C）：
//   - 每场 10 题、单卷。第一次机会考卷一，第二次考卷二，两卷互不重题
//   - 卷一固定为指定的 10 道，按下面的顺序出题。缺任何一道（不在 index 里，
//     也就是判不了分）就构建失败，并报出是哪一道
//   - 卷二从已复核的 SMT 题（index 里 db 为 DIAG75 且 id 以 SMT- 开头）按章节分层、
//     确定性地取 10 道：章节轮转，章内按 qid 升序；与卷一不重题。
//     不足时按书中专题轮转补入 Compendium，合计仍不足时卷二不出（null）。
//   - 只有卷一落在经典区的题打 reserved。补充题池中的真题保留在原练习区。

import { DIAG75_COMPENDIUM_TOPICS } from './diag75-compendium.mjs';

/** diag.json 的形状版本。v1 是 GMAT 两卷制（2026-09 下线），前端的形状闸一律拒收 */
export const DIAG75_VERSION = 2;
/** diag.json 里的考试名，前端形状闸也认它 */
export const DIAG75_EXAM = '7.5+';
/** 每卷题数 */
export const DIAG75_PAPER_SIZE = 10;

/**
 * 卷一：用户指定的 10 道（2026-09-18 转来的文章），出题顺序就是这个顺序。
 * label 只用来在构建失败时把「是哪道」说清楚，不进产物
 */
export const DIAG75_PAPER1_SPEC = Object.freeze([
  { qid: 20132101203120, label: 'TMUA Mock Yotta P1 Q20' },
  { qid: 20132101203117, label: 'TMUA Mock Yotta P1 Q17' },
  { qid: 20132101203115, label: 'TMUA Mock Yotta P1 Q15' },
  { qid: 20050300104, label: 'MAT 2005 Q1D' },
  { qid: 20040300103, label: 'MAT 2004 Q1C' },
  { qid: 20050300102, label: 'MAT 2005 Q1B' },
  { qid: 20180211900, label: 'TMUA 2018 P1 Q19' },
  { qid: 20132101203108, label: 'TMUA Mock Yotta P1 Q8' },
  { qid: 99000200100, label: '野题 Wild-Q01' },
  { qid: 20230300110, label: 'MAT 2023 Q1J' },
]);

export const DIAG75_PAPER1 = Object.freeze(DIAG75_PAPER1_SPEC.map((item) => item.qid));

const PAPER1_LABELS = new Map(DIAG75_PAPER1_SPEC.map((item) => [item.qid, item.label]));

/**
 * 卷一取哪份清单。环境变量 DIAG75_PAPER1 只给测试用（同 EXAM_OUT / BANK_PATH /
 * MIN_GRADEABLE）：
 *   未设置     → 生产用的那 10 道
 *   'off'      → 不出 7.5+ 的卷：合成题库里根本没有这 10 道题，那些测试测的也不是诊断
 *   '1,2,3,…'  → 用这份清单当卷一，给合成题库测组卷与校验
 * 返回 null 表示 'off'；认不出来的值直接抛错——配错了就该当场炸，不能悄悄退回默认
 */
export function paper1FromEnv(value) {
  if (value === undefined) return [...DIAG75_PAPER1];
  const text = String(value).trim();
  if (text.toLowerCase() === 'off') return null;
  const qids = text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map(Number);
  if (qids.length === 0 || qids.some((qid) => !Number.isSafeInteger(qid) || qid <= 0)) {
    throw new Error(`DIAG75_PAPER1 认不出来：${JSON.stringify(value)}（应为 off 或逗号分隔的 qid）`);
  }
  return qids;
}

/** 构建日志里「是哪道」：认得的带上卷号，认不得的只报 qid */
function describe(qid, position) {
  const label = PAPER1_LABELS.get(qid);
  return `卷一第 ${position} 题 ${qid}${label ? `（${label}）` : ''}`;
}

/**
 * 卷一的问题清单；空数组就是通过。
 *
 * 「可判分」与「在 index 里」是同一件事：build-data 只把能自动判分的题写进 index，
 * 缺答案、选项解析不出、被损坏闸拦下、复核闸没过的题一律进不来。
 * 所以这里只查 has(qid)——index 是唯一的判据，不再另起一套「能不能判分」的规则。
 */
export function paper1Problems(qids, indexed) {
  const problems = [];
  if (qids.length !== DIAG75_PAPER_SIZE) {
    problems.push(`卷一应为 ${DIAG75_PAPER_SIZE} 道，实为 ${qids.length} 道`);
  }
  const seen = new Set();
  qids.forEach((qid, i) => {
    if (seen.has(qid)) problems.push(`${describe(qid, i + 1)}：重复出现`);
    seen.add(qid);
    if (!indexed.has(qid)) problems.push(`${describe(qid, i + 1)}：不在 index 里（缺题，或判不了分被跳过）`);
  });
  return problems;
}

/** 'SMT-Ch10-Q3' → 10；认不出章号返回 null */
export function smtChapter(id) {
  const m = /^SMT-Ch(\d+)-/.exec(String(id || ''));
  return m ? Number(m[1]) : null;
}

/** 每轮按顺序从每个非空层取一道。 */
function rotate(strata) {
  const ordered = [];
  for (let round = 0; strata.some((group) => round < group.length); round++) {
    for (const group of strata) {
      if (round < group.length) ordered.push(group[round]);
    }
  }
  return ordered;
}

/** 卷二与解锁后加练共用候选顺序。SMT 先按章号轮转，章内按 qid 升序。 */
export function diagnosticPoolQids(smtCandidates, extraCandidates = [], exclude = new Set()) {
  const byChapter = new Map();
  for (const { qid, id } of smtCandidates) {
    if (!String(id || '').startsWith('SMT-') || exclude.has(qid)) continue;
    const chapter = smtChapter(id) ?? Number.POSITIVE_INFINITY;
    if (!byChapter.has(chapter)) byChapter.set(chapter, new Set());
    byChapter.get(chapter).add(qid);
  }
  const strata = [...byChapter.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, qids]) => [...qids].sort((a, b) => a - b));
  const smt = new Set(rotate(strata));

  // 先排除卷一和已收录的题，确保重复题不占轮转名额。未知专题统一排在最后。
  const seen = new Set([...exclude, ...smt]);
  const byTopic = new Map(DIAG75_COMPENDIUM_TOPICS.map((topic) => [topic, []]));
  const other = [];
  for (const { qid, topic } of extraCandidates) {
    if (seen.has(qid)) continue;
    seen.add(qid);
    (byTopic.get(topic) ?? other).push(qid);
  }
  return [...smt, ...rotate([...byTopic.values(), other])];
}

/** 固定取候选序列的前 size 道，绝不发残卷。 */
export function selectPaper2(candidates, exclude = new Set(), size = DIAG75_PAPER_SIZE, extraCandidates = []) {
  const pool = diagnosticPoolQids(candidates, extraCandidates, exclude);
  return pool.length < size ? null : pool.slice(0, size);
}

/**
 * 从指定试卷（目前仅卷一）中找出要移出练习抽题池的经典区题（reserved）。
 *
 * 判据写成结构而不是写死两个 qid：「经典区」＝ 非 hidden、非 diag。今天正好是
 * TMUA 2018 P1 Q19 与 MAT 2023 Q1J（测试钉住）；哪天卷一换题，规则自己跟上。
 * 9.0 Trivial 区（hidden）的考题不收：解锁后仍可在原区练习。
 */
export function reservedQids(papers, indexByQid) {
  const out = new Set();
  for (const qids of papers) {
    for (const qid of qids || []) {
      const entry = indexByQid.get(qid);
      if (entry && !entry.hidden && !entry.diag) out.add(qid);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** diag.json 的内容。卷二可以是 null（准备中），卷一永远是满的数组 */
export function diagnosticPapersJson(p1, p2, pool) {
  return {
    v: DIAG75_VERSION,
    exam: DIAG75_EXAM,
    papers: [
      { id: 'p1', qids: [...p1] },
      { id: 'p2', qids: p2 ? [...p2] : null },
    ],
    ...(Array.isArray(pool) && pool.length > 0 ? { pool: [...pool] } : {}),
  };
}
