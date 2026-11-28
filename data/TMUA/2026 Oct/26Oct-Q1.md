---
database: TMUA
qid: 20260210100
id: 26Oct-Q1
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q1
section: MCQ
difficulty: 0
topics: [Miscellaneous Pure, Function, Trigonometry]
subtopics: [Graph Sketching, Exponentials and Logarithms, Trigonometry]
tags: [Graph-Matching, Composite-Function, Range, Periodicity]
status: 已入库
---
## 题目
Which of the following is the graph of

$$y = 3^{\sin x}?$$

![[Image/26Oct-Q1-fig1.png]]
$$\mathbf{A} \quad \text{graph (A)}$$

$$\mathbf{B} \quad \text{graph (B)}$$

$$\mathbf{C} \quad \text{graph (C)}$$

$$\mathbf{D} \quad \text{graph (D)}$$

$$\mathbf{E} \quad \text{graph (E)}$$

$$\mathbf{F} \quad \text{graph (F)}$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 1（原题号 Question 1），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另对原图六个面板逐像素量取坐标轴刻度与曲线极值独立复核：(E) 测得最大 $\approx 2.97$、最小 $\approx 0.34$、峰在 $x \approx 1.57$、过 $(0,1)$，周期 $\approx 6.3$，与 $3^{\sin x}$ 的 $3$、$\tfrac{1}{3}$、$\tfrac{\pi}{2}$、$1$、$2\pi$ 一一吻合；(F) 同样是最大 $3$、最小 $\tfrac13$ 但峰在 $x=0$，即 $3^{\cos x}$。
- 选项图系 TikZ 重绘（原图带水印不能直接裁）。(A) $1-\cos x$、(E) $3^{\sin x}$、(F) $3^{\cos x}$ 与原图逐点吻合。(B)(C)(D) 三张干扰图的函数式无法从图上确定，按原图量得的极值、周期与关键点位置**形状近似**重绘：(B) 为小振幅正弦型曲线，在 $\tfrac13$ 与 $1$ 之间、峰在 $x=\tfrac{\pi}{2}$；(C) 为左端趋 $0$、右端急升、途中带小波纹的非周期曲线；(D) 为等幅波纹叠加指数爆炸、可取负值的曲线。三者「错在哪里」与原图一致，不影响作答。

## 答案
E

## 解析
Since $-1 \leq \sin x \leq 1$ for every real $x$, and $t \mapsto 3^{t}$ is increasing, the range of the function is

$$3^{-1} \leq 3^{\sin x} \leq 3^{1}, \qquad \text{that is} \qquad \frac{1}{3} \leq y \leq 3.$$

Three features pin the graph down.

**Positivity.** An exponential is never zero, so $y > 0$ for all $x$. Graph (A) touches the $x$-axis at its minima and graph (D) dips below it, so neither can be the answer.

**Periodicity.** $\sin x$ has period $2\pi$, so $y = 3^{\sin x}$ is periodic with period $2\pi \approx 6.28$. Graphs (C) and (D) are not periodic at all — they are flat near zero on the left and blow up on the right — and they also climb well above the maximum value $3$. Both are out.

**Position of the extremes.** The maximum $y = 3$ occurs where $\sin x = 1$, i.e. at $x = \frac{\pi}{2} + 2k\pi$, and the minimum $y = \frac{1}{3}$ where $\sin x = -1$, i.e. at $x = -\frac{\pi}{2} + 2k\pi$. In particular $y = 3^{0} = 1$ at $x = 0$, which is neither a maximum nor a minimum.

Graph (B) is positive and periodic with the right period, but its greatest value is about $1$ instead of $3$, so it is wrong.

That leaves (E) and (F), which both oscillate between $\frac{1}{3}$ and $3$ with period $2\pi$. They differ in phase: graph (F) has a peak on the $y$-axis, whereas we need $y = 1$ there — (F) is the graph of $3^{\cos x}$. Graph (E) peaks at $x \approx 1.57 = \frac{\pi}{2}$, bottoms out at $x \approx -1.57 = -\frac{\pi}{2}$, and crosses the $y$-axis at height $1$.

A final consistency check on (E): because the exponential stretches the part of the range above $1$ and compresses the part below it, the peaks are narrow and the troughs are broad and flat, which is exactly the shape drawn.

The answer is E.
