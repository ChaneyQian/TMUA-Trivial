---
database: TMUA
qid: 20260210200
id: 26Oct-Q2
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q2
section: MCQ
difficulty: 0
topics: [Sequences and Series, Function]
subtopics: [AP GP, Exponentials and Logarithms]
tags: [Arithmetic-Sequence, Arithmetic-Mean, Log-Laws]
status: 已入库
---
## 题目
The first three terms of an arithmetic sequence are, in order,

$$\log_{3} 4, \qquad x, \qquad \log_{3} 16.$$

What is the value of $x$?

$$\mathbf{A} \quad \log_{3} 8$$

$$\mathbf{B} \quad \log_{3} 10$$

$$\mathbf{C} \quad \frac{1}{2}\log_{3} 20$$

$$\mathbf{D} \quad \sqrt{2}\,\log_{3} 4$$

$$\mathbf{E} \quad \frac{1}{2}\log_{3} 12$$

$$\mathbf{F} \quad \frac{2}{3}\log_{3} 16$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 2（原题号 Question 2），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另把六个选项全部化成小数独立复核（$\log_3 8 = 1.892789$ 与 $\tfrac12(\log_3 4 + \log_3 16)$ 相等，其余五个分别为 $2.095903$、$1.363417$、$1.784539$、$1.130930$、$1.682479$，均不等），正确选项唯一。

## 答案
A

## 解析
In an arithmetic sequence consecutive differences are equal, so the middle term is the mean of its two neighbours:

$$x - \log_{3} 4 = \log_{3} 16 - x \quad \Longrightarrow \quad 2x = \log_{3} 4 + \log_{3} 16.$$

By the addition law for logarithms, $\log_{3} 4 + \log_{3} 16 = \log_{3}(4 \times 16) = \log_{3} 64$, so

$$x = \frac{1}{2}\log_{3} 64 = \log_{3} 64^{1/2} = \log_{3} 8.$$

It is quicker still to write everything in terms of $\log_{3} 2$: the three terms are $2\log_{3}2$, $x$, $4\log_{3}2$, so $x = 3\log_{3} 2 = \log_{3} 8$, and the common difference is $\log_{3} 2$.

The distractors each correspond to a specific slip. Option B, $\log_{3} 10$, averages the *arguments* $4$ and $16$ instead of the logarithms. Option C, $\frac{1}{2}\log_{3} 20$, turns the sum of two logarithms into the logarithm of the sum, $\log_{3}(4+16)$. Option D, $\sqrt{2}\log_{3}4$, is the *geometric* mean $\sqrt{\log_{3}4 \cdot \log_{3}16} = \sqrt{\log_{3}4 \cdot 2\log_{3}4}$, i.e. it treats the sequence as geometric rather than arithmetic. Options E and F are simply numbers of the wrong size.

The answer is A.
