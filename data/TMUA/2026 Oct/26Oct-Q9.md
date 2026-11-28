---
database: TMUA
qid: 20260210900
id: 26Oct-Q9
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q9
section: MCQ
difficulty: 0
topics: [Calculus, Geometry]
subtopics: [Differentiation Application, Coordinate Geometry]
tags: [Normal-Line, Intercepts, Midpoint, Negative-Indices]
status: 已入库
---
## 题目
The line $L$ is the normal to the curve

$$y = -\frac{4}{x^{2}}$$

at $x = \sqrt{2}$. The line $L$ meets the $x$-axis at $P$ and the $y$-axis at $Q$. What are the coordinates of the midpoint of $PQ$?

$$\mathbf{A} \quad \left(-\frac{5\sqrt{2}}{4},\, -\frac{5}{4}\right)$$

$$\mathbf{B} \quad \left(-\frac{3\sqrt{2}}{2},\, -\frac{3}{4}\right)$$

$$\mathbf{C} \quad \left(-\frac{\sqrt{2}}{2},\, -\frac{3}{4}\right)$$

$$\mathbf{D} \quad \left(\frac{\sqrt{2}}{4},\, 1\right)$$

$$\mathbf{E} \quad \left(\frac{3\sqrt{2}}{4},\, -3\right)$$

$$\mathbf{F} \quad \left(\frac{5\sqrt{2}}{2},\, -\frac{5}{4}\right)$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 9（原题号 Question 9），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另用符号计算独立复核法线为 $y = -\tfrac{\sqrt2}{4}x - \tfrac32$，$P = (-3\sqrt2, 0)$、$Q = (0, -\tfrac32)$，中点 $\left(-\tfrac{3\sqrt2}{2}, -\tfrac34\right) \approx (-2.1213,\, -0.75)$。

## 答案
B

## 解析
Write the curve as $y = -4x^{-2}$ and differentiate:

$$\frac{\mathrm{d}y}{\mathrm{d}x} = 8x^{-3} = \frac{8}{x^{3}}.$$

At $x = \sqrt{2}$ we have $x^{2} = 2$ and $x^{3} = 2\sqrt{2}$, so the point on the curve is

$$\left(\sqrt{2},\, -\frac{4}{2}\right) = \left(\sqrt{2},\, -2\right),$$

and the gradient of the tangent there is

$$\frac{8}{2\sqrt{2}} = \frac{4}{\sqrt{2}} = 2\sqrt{2}.$$

The normal is perpendicular to the tangent, so its gradient is

$$-\frac{1}{2\sqrt{2}} = -\frac{\sqrt{2}}{4}.$$

Hence $L$ has equation

$$y + 2 = -\frac{\sqrt{2}}{4}\left(x - \sqrt{2}\right) = -\frac{\sqrt{2}}{4}x + \frac{2}{4},$$

that is

$$y = -\frac{\sqrt{2}}{4}x - \frac{3}{2}.$$

Setting $x = 0$ gives $Q = \left(0,\, -\frac{3}{2}\right)$. Setting $y = 0$ gives $\frac{\sqrt{2}}{4}x = -\frac{3}{2}$, so $x = -\frac{6}{\sqrt{2}} = -3\sqrt{2}$ and $P = \left(-3\sqrt{2},\, 0\right)$.

The midpoint of $PQ$ is therefore

$$\left(\frac{-3\sqrt{2} + 0}{2},\, \frac{0 - \frac{3}{2}}{2}\right) = \left(-\frac{3\sqrt{2}}{2},\, -\frac{3}{4}\right).$$

The usual slips are to use the tangent gradient $2\sqrt{2}$ in place of the normal gradient, and to forget the $+\frac{2}{4}$ that comes from $-\frac{\sqrt{2}}{4} \times \left(-\sqrt{2}\right)$ when expanding, which shifts the intercept and hence both $P$ and $Q$.

The answer is B.
