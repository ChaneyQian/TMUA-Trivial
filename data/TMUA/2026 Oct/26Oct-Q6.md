---
database: TMUA
qid: 20260210600
id: 26Oct-Q6
paper: TMUA 2026 Oct CN Recall
year: 2026
number: Q6
section: MCQ
difficulty: 0
topics: [Probability]
subtopics: [Elementary Probability]
tags: [Complement-Rule, Primes, Elimination]
status: 已入库
---
## 题目
A biased six-sided die has faces labelled 1 to 6. The probability of rolling a 1 is 0.2, the probability of rolling an even number is 0.4, and the probability of rolling a prime number is 0.7. What is the probability of rolling a 2?

$$\mathbf{A} \quad 0.1$$

$$\mathbf{B} \quad 0.2$$

$$\mathbf{C} \quad 0.28$$

$$\mathbf{D} \quad 0.3$$

$$\mathbf{E} \quad 0.55$$

$$\mathbf{F} \quad 0.9$$

$$\mathbf{G} \quad 1.1$$

$$\mathbf{H} \quad \text{There is insufficient information to determine the probability of rolling a 2.}$$

## 备注

### 我的备注

### AI备注
- 来源：小红书「白话版math」《2026年TMUA回忆版题目（一）》图 6（原题号 Question 6），由学生回忆 + 网图整理排版，非官方原卷；选项为整理者所给。
- 答案 **C 级**：原帖无答案，统筹者自解，另构造一组满足全部条件的具体分布 $(p_1,\dots,p_6) = (0.2,\,0.3,\,0.2,\,0.05,\,0.2,\,0.05)$ 独立复核（总和 $1$、偶数 $0.4$、质数 $0.7$ 全部对上），说明该骰子确实存在，故 H 不成立。

## 答案
D

## 解析
Write $p_{k}$ for the probability of rolling the face $k$, so that $p_{1} + p_{2} + \cdots + p_{6} = 1$.

The even faces are $2, 4, 6$, so

$$p_{2} + p_{4} + p_{6} = 0.4,$$

and therefore the odd faces carry the rest:

$$p_{1} + p_{3} + p_{5} = 1 - 0.4 = 0.6.$$

Since $p_{1} = 0.2$, this gives

$$p_{3} + p_{5} = 0.6 - 0.2 = 0.4.$$

The primes between 1 and 6 are $2, 3, 5$ — note that $1$ is **not** prime — so

$$p_{2} + p_{3} + p_{5} = 0.7.$$

Subtracting the previous line,

$$p_{2} = 0.7 - 0.4 = 0.3.$$

This is forced by the data, so option H is wrong; and the die really can exist, for example with $(p_{1}, \ldots, p_{6}) = (0.2,\, 0.3,\, 0.2,\, 0.05,\, 0.2,\, 0.05)$, which satisfies every condition. (Note that $p_{4} + p_{6} = 0.4 - 0.3 = 0.1$ is forced too, though the split between them is not.)

Counting $1$ as prime would instead give $p_{2} + p_{3} + p_{5} = 0.7 - 0.2 = 0.5$ and hence $p_{2} = 0.1$, which is option A — the trap.

The answer is D.
