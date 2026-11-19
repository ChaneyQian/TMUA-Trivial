---
database: TMUA
qid: 20260200100
id: 26Jan-Q1
paper: TMUA 2026 Jan Misc
year: 2026
number: Q1
section: MCQ
difficulty: 0
topics: [Polynomial, Calculus]
subtopics: [Vieta's Formulas, Solution of Equations, Differentiation Application]
tags: [Repeated-Root, Stationary-Points, Sum-of-Roots]
status: 已入库
---
## 题目
A cubic function $f(x) = ax^{3} + bx^{2} + cx + d$ has a turning point on the $y$-axis, but not at the origin. Given that the curve has exactly two distinct $x$-intercepts $p$ and $q$.

Which of the following is a correct expression for the sum $p + q$?

$$\mathbf{A} \quad -\frac{b}{a}$$

$$\mathbf{B} \quad \frac{b}{a}$$

$$\mathbf{C} \quad -\frac{2b}{3a}$$

$$\mathbf{D} \quad 0$$

$$\mathbf{E} \quad -\frac{b}{3a}$$

$$\mathbf{F} \quad \text{It cannot be determined uniquely without the value of } d.$$

## 备注

### 我的备注

### AI备注
- 来源：网上截图（原题号 **20**），出处不明，排版像官方卷但**无从核实**是否为 2026 年 1 月考题。原图 `TMUA MD/figs/TMUA-2026-Jan-misc/src/Pasted image 20260913204019.png`。
- 答案 **C 级**：无答案键，统筹者自解，另随机构造 6 条满足题设的三次曲线，数值求根确认恰两相异实根且 $p + q = -\frac{b}{3a}$。
- 相近题（同一设定，数据或问法不同）：[[TMUA/2024/24-Q14|24-Q14]]——同为「三次函数在 y 轴上有驻点（即一次项系数为 0）」；24-Q14 求 3 相异根时 q 的范围，26Jan-Q1 求两个 x 截距之和。
- 相近题（同一设定，数据或问法不同）：[[TMUA/2024/24-Q23|24-Q23]]——同为「一般三次 ax³+bx²+cx+d 的驻点与系数的关系」；一问驻点异号的充要条件，一由驻点落在 y 轴求两根之和。

## 答案
E

## 解析
A turning point on the $y$-axis means $f'(0) = 0$, and since $f'(x) = 3ax^{2} + 2bx + c$ this gives $c = 0$. The turning point is not at the origin, so $f(0) = d \neq 0$.

A cubic with exactly two distinct real roots must have one repeated root $\alpha$ and one simple root $\beta$. At a repeated root both $f(\alpha) = 0$ and $f'(\alpha) = 0$. Now
$$f'(x) = 3ax^{2} + 2bx = x(3ax + 2b),$$
so $\alpha = 0$ or $\alpha = -\frac{2b}{3a}$. But $f(0) = d \neq 0$, so $\alpha = -\frac{2b}{3a}$ (and in particular $b \neq 0$).

The sum of the roots counted with multiplicity is $-\frac{b}{a}$, so
$$2\alpha + \beta = -\frac{b}{a} \implies \beta = -\frac{b}{a} + \frac{4b}{3a} = \frac{b}{3a}.$$

Therefore
$$p + q = \alpha + \beta = -\frac{2b}{3a} + \frac{b}{3a} = -\frac{b}{3a}.$$

The answer is E.
