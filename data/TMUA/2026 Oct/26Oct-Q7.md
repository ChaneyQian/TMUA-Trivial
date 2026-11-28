---
database: TMUA
qid: 20260210700
id: 26Oct-Q7
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q7
section: MCQ
difficulty: 0
topics: [Calculus]
subtopics: [Integration, Integral Identity]
tags: [Substitution, Reflection-in-y-Axis, Reversed-Limits, Signed-Area]
status: 已入库
---
## 题目
It is given that

$$\int_{a}^{b} f(x)\,\mathrm{d}x = R,$$

where $R$ is a real constant and $0 < a < b$. Which of the following integrals must also equal $R$?

$$\mathbf{A} \quad \int_{a}^{b} -f(x)\,\mathrm{d}x$$

$$\mathbf{B} \quad \int_{-a}^{-b} -f(x)\,\mathrm{d}x$$

$$\mathbf{C} \quad \int_{-b}^{-a} -f(x)\,\mathrm{d}x$$

$$\mathbf{D} \quad \int_{a}^{b} f(-x)\,\mathrm{d}x$$

$$\mathbf{E} \quad \int_{-a}^{-b} f(-x)\,\mathrm{d}x$$

$$\mathbf{F} \quad \int_{-b}^{-a} f(-x)\,\mathrm{d}x$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 7（原题号 Question 7），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另取 $f(x) = x^{2}+x+1$、$a = 1$、$b = 3$ 数值积分独立复核：$R = \tfrac{44}{3} \approx 14.6667$，六个选项依次为 $-14.6667$、$6.6667$、$-6.6667$、$6.6667$、$-14.6667$、$14.6667$，只有 F 相等。
- 相近题（同一设定，数据或问法不同）：[[TMUA/2025/25-Q26|25-Q26]]——同为「判断哪个经平移/反射后的定积分必与给定积分相等」；Q26 的 f 带反周期条件，26Oct-Q7 只给一般 f 作 x→−x。

## 答案
F

## 解析
The only transformation that can be carried out without knowing anything about $f$ is a substitution, so try $u = -x$ in the integrals that contain $f(-x)$.

For option F, put $u = -x$, so $\mathrm{d}u = -\,\mathrm{d}x$. When $x = -b$ we have $u = b$, and when $x = -a$ we have $u = a$. Hence

$$\int_{-b}^{-a} f(-x)\,\mathrm{d}x = \int_{b}^{a} f(u)\,(-\mathrm{d}u) = \int_{a}^{b} f(u)\,\mathrm{d}u = R.$$

So F always equals $R$.

Geometrically: replacing $x$ by $-x$ reflects the graph in the $y$-axis, carrying the strip $a \leq x \leq b$ onto the strip $-b \leq x \leq -a$. Since $0 < a < b$, the reflected limits in increasing order are $-b$ then $-a$, which is exactly the order in F; the signed area is unchanged.

Now the others.

Option A is $-\int_{a}^{b} f(x)\,\mathrm{d}x = -R$, which equals $R$ only in the special case $R = 0$.

Option E has the same integrand as F but with the limits the other way round, so it equals $-R$.

Options B and C involve $f(x)$ itself on the interval $[-b, -a]$, and option D involves $f(-x)$ on $[a, b]$, i.e. $f$ on $[-b, -a]$ again. Nothing in the question tells us anything about $f$ outside $[a, b]$, so none of these is determined.

A concrete counterexample settles all five at once: take $f(x) = x^{2} + x + 1$, $a = 1$, $b = 3$, so $R = \frac{44}{3}$. Then A and E give $-\frac{44}{3}$, B and D give $\frac{20}{3}$, and C gives $-\frac{20}{3}$, while F gives $\frac{44}{3}$.

The answer is F.
