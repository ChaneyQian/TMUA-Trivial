---
database: MAT
qid: 90010310103
id: Spec2-Q1C
paper: MAT Specimen 2
year: 2009
number: Q1C
section: MCQ
solution_source: 官方
difficulty: 0
topics: [Miscellaneous Pure, Function, Trigonometry]
subtopics: [Estimation and Bounds, Exponentials and Logarithms, Trigonometry]
tags: [重复题, Value-Comparison, Radian-Measure, Exact-Trig-Values]
duplicate_of: MAT/2004/04-Q1G.md
status: 已入库
---
## 题目
Which of the following numbers is largest in value? (All angles are given in radians.)
(a) $\tan\left(\dfrac{5\pi}{4}\right)$
(b) $\sin^{2}\left(\dfrac{5\pi}{4}\right)$
(c) $\log_{10}\left(\dfrac{5\pi}{4}\right)$
(d) $\log_{2}\left(\dfrac{5\pi}{4}\right)$

## 备注

### 我的备注

### AI备注
本题与 `MAT/2004/04-Q1G.md` 是同一道题——牛津样卷是从 1996–2006 历年真题里挑题拼成的。已打 `重复题` 标签、排除出组卷池，避免随机组卷时同题出现两次。本条保留的价值在于**解析是原卷官方版**（Dr. Richard Earl），而孪生题的解析是自撰的。

差异：2004 原卷的 (d) 是 $\ln\left(\tfrac{5\pi}{4}\right)$，本卷改成 $\log_{2}\left(\tfrac{5\pi}{4}\right)$（已回原卷页图亲验，非转写错误）。答案字母不变。

## 答案
D

## 解析
As $\tan$ has period $\pi$ then
$$
\tan\left(\frac{5\pi}{4}\right) = \tan\left(\frac{\pi}{4}\right) = 1.
$$
Also
$$
\sin^{2}\left(\frac{5\pi}{4}\right) = \left(\frac{-1}{\sqrt{2}}\right)^{2} = \frac{1}{2}.
$$
Now $3 < \pi < 4$ and so $3.75 < 5\pi/4 < 5$. This means
$$
\log_{10}\left(\frac{5\pi}{4}\right) < 1,
$$
but as $2 < 3.75$ then
$$
\log_{2}\left(\frac{5\pi}{4}\right) > 1.
$$
Hence the answer is (d).
