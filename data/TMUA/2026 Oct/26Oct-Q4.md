---
database: TMUA
qid: 20260210400
id: 26Oct-Q4
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q4
section: MCQ
difficulty: 0
topics: [Calculus, Geometry]
subtopics: [Differentiation Application, Coordinate Geometry]
tags: [Rate-of-Change, Intercepts, Triangle-Area, Fractional-Indices]
status: 已入库
---
## 题目
The gradient of the line $y = mx + 4$ varies with time according to

$$m = 2\sqrt{t},$$

where $t$ is measured in seconds and $t > 0$. Let $P$ be the area enclosed by the line and the coordinate axes. At what time, in seconds, is $P$ decreasing at a rate of 1 square unit per second?

$$\mathbf{A} \quad \sqrt[3]{4}$$

$$\mathbf{B} \quad \sqrt[3]{16}$$

$$\mathbf{C} \quad 2\sqrt{2}$$

$$\mathbf{D} \quad 4$$

$$\mathbf{E} \quad 8$$

$$\mathbf{F} \quad 16$$

$$\mathbf{G} \quad 64$$

$$\mathbf{H} \quad \sqrt{2}$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 4（原题号 Question 4），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另用符号微分独立复核：$P(t) = 4t^{-1/2}$、$P'(t) = -2t^{-3/2}$，解 $P'(t) = -1$ 得 $t = 2^{2/3} = \sqrt[3]{4} \approx 1.5874$（$\sqrt[3]{16} \approx 2.5198$、$2\sqrt2 \approx 2.8284$ 均不满足）。

## 答案
A

## 解析
The line $y = mx + 4$ meets the $y$-axis at $(0, 4)$ and the $x$-axis where $mx + 4 = 0$, i.e. at $\left(-\frac{4}{m},\, 0\right)$. Since $m = 2\sqrt{t} > 0$, the $x$-intercept is negative, and the region cut off with the axes is a right-angled triangle with legs $\frac{4}{m}$ and $4$. Hence

$$P = \frac{1}{2} \cdot \frac{4}{m} \cdot 4 = \frac{8}{m} = \frac{8}{2\sqrt{t}} = \frac{4}{\sqrt{t}} = 4t^{-1/2}.$$

Differentiating with respect to $t$,

$$\frac{\mathrm{d}P}{\mathrm{d}t} = -2t^{-3/2}.$$

(The sign confirms that $P$ is always decreasing, as it must be: a steeper line cuts off a smaller triangle.)

"Decreasing at a rate of 1 square unit per second" means $\dfrac{\mathrm{d}P}{\mathrm{d}t} = -1$, so

$$2t^{-3/2} = 1 \quad \Longrightarrow \quad t^{3/2} = 2 \quad \Longrightarrow \quad t = 2^{2/3} = \sqrt[3]{4}.$$

The common slip is to read $t^{3/2} = 2$ as $t = 2^{3/2} = 2\sqrt{2}$, which is option C; raising to the power $\frac{2}{3}$, not $\frac{3}{2}$, is what undoes the exponent.

The answer is A.
