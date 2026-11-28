---
database: MAT
qid: 90010310106
id: Spec2-Q1F
paper: MAT Specimen 2
year: 2009
number: Q1F
section: MCQ
solution_source: 官方
difficulty: 0
topics: [Algebra (Basic), Geometry]
subtopics: [Algebra Manipulation, Coordinate Geometry]
tags: [重复题, Vertex-Form, Completing-the-Square, Distance-Minimisation, Quadratic-in-a-Squared]
duplicate_of: MAT/2004/04-Q1C.md
status: 已入库
---
## 题目
The turning point of the parabola
$$
y = x^{2} - 2ax + 1
$$
is closest to the origin when
(a) $a = 0$
(b) $a = \pm 1$
(c) $a = \pm\dfrac{1}{\sqrt{2}}$ or $a = 0$
(d) $a = \pm\dfrac{1}{\sqrt{2}}$.

## 备注

### 我的备注

### AI备注
本题与 `MAT/2004/04-Q1C.md` 是同一道题——牛津样卷是从 1996–2006 历年真题里挑题拼成的。已打 `重复题` 标签、排除出组卷池，避免随机组卷时同题出现两次。本条保留的价值在于**解析是原卷官方版**（Dr. Richard Earl），而孪生题的解析是自撰的。

## 答案
D

## 解析
As
$$
y = x^{2} - 2ax + 1 = (x - a)^{2} + \left(1 - a^{2}\right)
$$
then the parabola's turning point is at $\left(a,\, 1 - a^{2}\right)$.

The distance $D$ from the origin to this point satisfies
$$
D^{2} = a^{2} + \left(1 - a^{2}\right)^{2} = a^{4} - a^{2} + 1 = \left(a^{2} - \frac{1}{2}\right)^{2} + \frac{3}{4}.
$$
So $D^{2}$, and hence $D$, are at a minimum when $a^{2} = 1/2$. The answer is (d).
