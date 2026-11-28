---
database: TMUA
qid: 20260210300
id: 26Oct-Q3
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q3
section: MCQ
difficulty: 0
topics: [Algebra (Basic)]
subtopics: [Algebra Manipulation]
tags: [Comparing-Coefficients, Perfect-Square-Form]
status: 已入库
---
## 题目
The polynomial

$$4x^{4} + 16x^{3} + mx^{2} - 16x + n$$

can be written as $(2x^{2} + px + q)^{2}$, where $m$, $n$, $p$ and $q$ are real constants. What is the value of $m + 2n$?

$$\mathbf{A} \quad 0$$

$$\mathbf{B} \quad 16$$

$$\mathbf{C} \quad 24$$

$$\mathbf{D} \quad 32$$

$$\mathbf{E} \quad 68$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 3（原题号 Question 3），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另用符号展开 $(2x^2+4x-2)^2 = 4x^4+16x^3+8x^2-16x+4$ 回代独立复核，$m=8$、$n=4$、$m+2n=16$。

## 答案
B

## 解析
Expand the square:

$$(2x^{2} + px + q)^{2} = 4x^{4} + 4px^{3} + (p^{2} + 4q)x^{2} + 2pq\,x + q^{2}.$$

Now compare coefficients with $4x^{4} + 16x^{3} + mx^{2} - 16x + n$.

From the $x^{3}$ term: $4p = 16$, so $p = 4$.

From the $x$ term: $2pq = -16$, so $8q = -16$ and $q = -2$.

The remaining two coefficients are then determined:

$$m = p^{2} + 4q = 16 - 8 = 8, \qquad n = q^{2} = (-2)^{2} = 4.$$

Hence

$$m + 2n = 8 + 2 \times 4 = 16.$$

As a check, $(2x^{2} + 4x - 2)^{2} = 4x^{4} + 16x^{3} + 8x^{2} - 16x + 4$, which has the required shape.

Note that $m$ and $n$ are forced: the $x^{3}$ and $x$ coefficients already fix $p$ and $q$ completely, so there is no second solution to combine. A sign slip in $2pq = -16$, giving $q = +2$, produces $m = p^{2} + 4q = 24$ and $n = 4$, hence the distractors $24$ (option C, which is that wrong $m$) and $32$ (option D, that wrong $m + 2n$).

The answer is B.
