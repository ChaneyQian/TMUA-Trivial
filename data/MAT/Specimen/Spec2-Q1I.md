---
database: MAT
qid: 90010310109
id: Spec2-Q1I
paper: MAT Specimen 2
year: 2009
number: Q1I
section: MCQ
solution_source: 官方
difficulty: 0
topics: [Function, Miscellaneous Pure]
subtopics: [Exponentials and Logarithms, Estimation and Bounds]
tags: [重复题, Log-Bounds, Power-Comparison]
duplicate_of: MAT/2002/02-Q1F.md
status: 已入库
---
## 题目
Observe that $2^{3} = 8$, $2^{5} = 32$, $3^{2} = 9$ and $3^{3} = 27$. From these facts, we can deduce that $\log_{2} 3$, the logarithm of $3$ to base $2$, is
(a) between $1\dfrac{1}{3}$ and $1\dfrac{1}{2}$;
(b) between $1\dfrac{1}{2}$ and $1\dfrac{2}{3}$;
(c) between $1\dfrac{2}{3}$ and $2$;
(d) between $2$ and $3$.

## 备注

### 我的备注

### AI备注
本题与 `MAT/2002/02-Q1F.md` 是同一道题——牛津样卷是从 1996–2006 历年真题里挑题拼成的。已打 `重复题` 标签、排除出组卷池，避免随机组卷时同题出现两次。本条保留的价值在于**解析是原卷官方版**（Dr. Richard Earl），而孪生题的解析是自撰的。

差异：2002 原卷的 (d) 是「none of the above」，本卷改成「between $2$ and $3$」（已回原卷页图亲验，非转写错误）。答案字母不变。

## 答案
B

## 解析
We are told that
$$
2^{3} < 3^{2} < 3^{3} < 2^{5}.
$$
So, taking logarithms to base $2$ of these inequalities (remembering $\log_{2} x$ is an increasing function) then
$$
3 < 2\log_{2} 3 < 3 \log_{2} 3 < 5.
$$
Hence
$$
\frac{3}{2} < \log_{2} 3 < \frac{5}{3},
$$
and the answer is (b).
