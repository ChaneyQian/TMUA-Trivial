---
database: TMUA
qid: 20260210500
id: 26Oct-Q5
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q5
section: MCQ
difficulty: 0
topics: [Polynomial, Calculus]
subtopics: [Factor and Remainder Theorem, Solution of Equations, Differentiation]
tags: [Repeated-Root, Factor-Theorem, Cubic]
status: 已入库
---
## 题目
Let

$$f(x) = x^{3} + 5x^{2} + 3x + c.$$

If $f'(x)$ and $f(x)$ have a common linear factor, what is the sum of all possible values of $c$?

$$\mathbf{A} \quad -10$$

$$\mathbf{B} \quad -\frac{230}{27}$$

$$\mathbf{C} \quad -\frac{10}{3}$$

$$\mathbf{D} \quad -1$$

$$\mathbf{E} \quad -\frac{14}{27}$$

$$\mathbf{F} \quad \frac{50}{27}$$

$$\mathbf{G} \quad \frac{8}{3}$$

$$\mathbf{H} \quad \frac{256}{27}$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 5（原题号 Question 5），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另用符号计算对 $c = -9$ 与 $c = \tfrac{13}{27}$ 分别求 $\gcd(f, f')$，得 $x+3$ 与 $x+\tfrac13$ 确为公因式，两值之和 $-\tfrac{230}{27} \approx -8.5185$。
- 相近题（同一设定，数据或问法不同）：[[TMUA/2024/24-Q14|24-Q14]]——同为「三次多项式的常数项取何值时出现重根/三相异根」；24-Q14 求三相异根的 q 范围，26Oct-Q5 求使 f 与 f′ 有公共一次因式（即有重根）的 c 之和。

## 答案
B

## 解析
Differentiate and factorise:

$$f'(x) = 3x^{2} + 10x + 3 = (3x + 1)(x + 3).$$

Any common linear factor of $f$ and $f'$ must in particular be a factor of $f'$, so it is $3x + 1$ or $x + 3$ (up to a constant multiple). Equivalently, $f$ must vanish at $x = -\frac{1}{3}$ or at $x = -3$.

**Case $x = -3$:**

$$f(-3) = -27 + 45 - 9 + c = 9 + c,$$

so $f(-3) = 0$ gives $c = -9$.

**Case $x = -\frac{1}{3}$:**

$$f\left(-\tfrac{1}{3}\right) = -\frac{1}{27} + \frac{5}{9} - 1 + c = \frac{-1 + 15 - 27}{27} + c = -\frac{13}{27} + c,$$

so $c = \frac{13}{27}$.

Both values genuinely work (and are different), so "all possible values of $c$" means exactly these two, and

$$-9 + \frac{13}{27} = \frac{-243 + 13}{27} = -\frac{230}{27}.$$

Note the standard reformulation: $f$ and $f'$ share a linear factor precisely when $f$ has a repeated root. With $c = -9$ one gets $f(x) = (x+3)^{2}(x-1)$, and with $c = \frac{13}{27}$ one gets $f(x) = \left(x + \frac{1}{3}\right)^{2}(x + \frac{13}{3})$.

Option C, $-\frac{10}{3}$, is the sum of the roots $-3$ and $-\frac{1}{3}$ of $f'$, not the sum of the corresponding values of $c$.

The answer is B.
