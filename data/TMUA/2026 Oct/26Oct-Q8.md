---
database: TMUA
qid: 20260210800
id: 26Oct-Q8
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q8
section: MCQ
difficulty: 0
topics: [Geometry]
subtopics: [Coordinate Geometry]
tags: [Equations-of-Circles, Tangency, Perpendicular-Distance, Chord-Length, Central-Angle, Arc-Length]
status: 已入库
---
## 题目
A circle $C$ has radius 4 and its centre lies above the $x$-axis. The $x$-axis is tangent to $C$ at $(2, 0)$. The line

$$y = \sqrt{3}\,x - 2\sqrt{3}$$

intersects $C$ at $P$ and $Q$. What is the length of the minor arc $PQ$?

$$\mathbf{A} \quad \frac{\pi}{3}$$

$$\mathbf{B} \quad \frac{2\pi}{3}$$

$$\mathbf{C} \quad \frac{4\pi}{3}$$

$$\mathbf{D} \quad \frac{8\pi}{3}$$

$$\mathbf{E} \quad \frac{16\pi}{3}$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 8（原题号 Question 8），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另解联立方程求出两交点 $(2,0)$ 与 $(2+2\sqrt3,\,6)$，由向量夹角独立复核圆心角 $=120^\circ$、劣弧 $= 4 \times \tfrac{2\pi}{3} = \tfrac{8\pi}{3} \approx 8.3776$。
- 相近题（同一设定，数据或问法不同）：[[TMUA/2025/25-Q46|25-Q46]]——同为「与 x 轴相切的圆（半径=圆心纵坐标）」；Q46 由过定点求圆心横坐标之和，26Oct-Q8 求一条直线截出的劣弧长。

## 答案
D

## 解析
**The circle.** A tangent is perpendicular to the radius at the point of contact, so the radius to $(2, 0)$ is vertical and the centre is $(2, \pm 4)$. The centre lies above the $x$-axis, so it is $(2, 4)$ and

$$C: \quad (x - 2)^{2} + (y - 4)^{2} = 16.$$

**The chord.** Write the line as $\sqrt{3}\,x - y - 2\sqrt{3} = 0$. Its perpendicular distance from the centre is

$$d = \frac{\left|\sqrt{3}\cdot 2 - 4 - 2\sqrt{3}\right|}{\sqrt{(\sqrt{3})^{2} + (-1)^{2}}} = \frac{|-4|}{2} = 2.$$

Since $d = 2 < 4$, the line really does cut the circle twice. The half-chord is

$$\sqrt{r^{2} - d^{2}} = \sqrt{16 - 4} = 2\sqrt{3},$$

so $PQ = 4\sqrt{3}$.

**The angle at the centre.** If the chord subtends an angle $2\theta$ at the centre, then $\sin\theta = \dfrac{2\sqrt{3}}{4} = \dfrac{\sqrt{3}}{2}$, so $\theta = 60^{\circ}$ and the angle subtended is $120^{\circ} = \dfrac{2\pi}{3}$ radians.

**The arc.** The minor arc is the one cut off by this angle, so its length is

$$r\,\theta_{\text{centre}} = 4 \times \frac{2\pi}{3} = \frac{8\pi}{3}.$$

As a check one can find the intersections directly: substituting $y = \sqrt{3}(x-2)$ and writing $u = x - 2$ gives $4u^{2} = 8\sqrt{3}\,u$, so $u = 0$ or $u = 2\sqrt{3}$, i.e. $P = (2, 0)$ — the point of tangency, which does lie on the line — and $Q = (2 + 2\sqrt{3},\, 6)$. The vectors from the centre are $(0, -4)$ and $(2\sqrt{3}, 2)$, whose cosine of the angle between them is $-\frac{8}{16} = -\frac{1}{2}$, confirming $120^{\circ}$.

Option E, $\frac{16\pi}{3}$, is the *major* arc: the circumference is $8\pi$ and $8\pi - \frac{8\pi}{3} = \frac{16\pi}{3}$.

The answer is D.
