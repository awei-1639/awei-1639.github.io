---
layout: '../../layouts/Post.astro'
title: 'OSTEP 第 7 章精读：CPU 调度基础、度量指标与经典策略全推演'
date: '2025-11-20'
tags: ['OSTEP', '第7章', 'CPU调度', 'FIFO', 'SJF', 'STCF', 'RoundRobin', '理论精读']
description: '不跳过任何技术细节！深入剖析操作系统的调度心智：从5大工作负载假设的逐步放宽，到周转时间与响应时间的经典博弈，再到 FIFO、SJF、STCF、RR 算法的甘特图手推与 I/O 重叠机制。'
---

## 引言：从运行机制到决策大脑

在上一章（[第 6 章：受限直接执行 LDE](/books/ostep-ch06-direct-execution)）中，我们彻底弄清了操作系统虚拟化 CPU 的**低层机制（Mechanism）**：
- 依靠硬件的双模式（User/Kernel Mode）与陷入表实现受限执行；
- 依靠硬件**时钟中断（Timer Interrupt）**在不听话的进程死循环中强行夺回 CPU 控制权；
- 依靠手写汇编（`swtch`）在内核栈上保存与恢复寄存器，完成无感的上下文切换。

这些机制回答了：“**操作系统如何（How）实现进程切换？**”

然而，硬件时钟中断一旦触发，内核重新握住方向盘时，一个更高级别的管理难题摆在面前：
> **在就绪队列（Ready Queue）中等待的众多进程里，操作系统应该挑选哪一个去使用 CPU？**

这就是操作系统的**高层策略（Policy）**，即**CPU 调度（Scheduling）**。

《OSTEP》作者 Remzi 教授在第 7 章中没有直接抛出复杂的现代调度器（如 Linux CFS），而是使用了一套极其精彩的**“假设-放宽（Relaxing Assumptions）”推演法**：从最理想化的数学玩具模型出发，逐步撕下不切实际的假设，一步步逼近真实操作系统面临的困境。

本文将完全遵照这一逻辑，带你用严谨的甘特图与数学公式推导每一个经典算法，绝不跳过任何推演细节。

---

## 一、调度度量指标（Scheduling Metrics）

在对比任何算法之前，必须首先建立量化评估的标准。本章引入了两大核心性能度量指标。

### 1. 周转时间（Turnaround Time）
周转时间衡量的是一个任务从**提交到达系统**到**彻底运行完毕**所花费的全部时间：

$$T_{\text{turnaround}} = T_{\text{completion}} - T_{\text{arrival}}$$

- $T_{\text{completion}}$：任务完成执行的时间戳；
- $T_{\text{arrival}}$：任务到达就绪队列的时间戳。

周转时间是一个典型的**性能指标（Performance Metric）**。平均周转时间越短，说明系统的吞吐量和批处理效率越高。

### 2. 响应时间（Response Time）
随着分时操作系统（Timesharing System）的诞生，用户坐在字符终端前与计算机进行交互（比如输入命令、编辑文本），用户不再只关心作业何时全部做完，而是极端在意**键盘按下去后系统多久给出第一次反应**。

响应时间定义为从**任务到达**到**它第一次被操作系统调度上 CPU 执行**的时间间隔：

$$T_{\text{response}} = T_{\text{firstrun}} - T_{\text{arrival}}$$

- $T_{\text{firstrun}}$：任务第一次获取 CPU 并开始运行的时间戳。

> **核心矛盾预警**：  
> 正如后文将详细证明的，**周转时间与响应时间在物理规律上存在天然的拮抗关系**。优化周转时间往往会扼杀响应时间，而追求极致响应时间则必须牺牲周转时间。

---

## 二、初始理想世界的 5 大工作负载假设

为了能够定量推导调度算法的优劣，Remzi 教授在全书开篇设立了一个几乎脱离现实的“真空环境”假设：

1. **假设 1（时长一致）**：每个作业的运行时间完全相同（Each job runs for the same amount of time）；
2. **假设 2（同时到达）**：所有作业都在同一时刻到达系统（All jobs arrive at the same time）；
3. **假设 3（非抢占式）**：一旦作业启动，必须一路运行直到结束，中途不可被打断（Once started, each job runs to completion）；
4. **假设 4（纯算无 I/O）**：所有作业只使用 CPU 进行纯算，不进行任何 I/O 请求（All jobs only use the CPU）；
5. **假设 5（全知神谕）**：每个作业在运行前，其运行时间都是已知的（The run-time of each job is known in advance）。

接下来，我们将像物理学家做受力分析一样，**逐一打破这些假设**。

---

## 三、算法演进一：FIFO（先来先服务）

在假设 1、2、3、4、5 全部成立的世界里，最简单的算法就是 **FIFO（First In, First Out）**，也称 **FCFS（First Come, First Served）**。

### 1. 理想基准测试
假设有三个作业 A、B、C 同时在 $T=0$ 到达系统，每个作业都需要运行 $10\text{s}$。
调度器按照到达队列依次执行 A、B、C：

```
时间轴 (秒):
0         10        20        30
[   A    ][   B    ][   C    ]
```

- 作业 A：$T_{\text{arrival}} = 0, T_{\text{completion}} = 10 \implies T_{\text{turnaround}} = 10 - 0 = 10$
- 作业 B：$T_{\text{arrival}} = 0, T_{\text{completion}} = 20 \implies T_{\text{turnaround}} = 20 - 0 = 20$
- 作业 C：$T_{\text{arrival}} = 0, T_{\text{completion}} = 30 \implies T_{\text{turnaround}} = 30 - 0 = 30$

**平均周转时间（Average Turnaround Time）**：

$$\text{Avg Turnaround} = \frac{10 + 20 + 30}{3} = 20\text{s}$$

在这个理想假设下，FIFO 表现得相当不错。

### 2. 放宽假设 1：作业运行时间不同 —— 灾难性的“护航效应”
现实中每个程序运行的时间怎么可能一样长？现在我们**废除假设 1**：允许作业运行时间不同。

- 作业 A 需要运行 $100\text{s}$；
- 作业 B 和 C 各自只需要运行 $10\text{s}$；
- 它们依然在 $T=0$ 同时到达，且 A 稍稍排在队列最前面。

按照 FIFO 算法执行：

```
时间轴 (秒):
0                                                 100       110       120
[                       A                        ][   B    ][   C    ]
```

我们来算一下残酷的数据：
- 作业 A：$T_{\text{completion}} = 100 \implies T_{\text{turnaround}} = 100$
- 作业 B：$T_{\text{completion}} = 110 \implies T_{\text{turnaround}} = 110$
- 作业 C：$T_{\text{completion}} = 120 \implies T_{\text{turnaround}} = 120$

$$\text{Avg Turnaround} = \frac{100 + 110 + 120}{3} = 110\text{s}$$

> **Convoy Effect（护航效应 / 护卫效应）**：  
> 一个极其沉重的大作业（A）霸占了关键资源，导致排在它后面的轻量级短作业（B、C）被迫承受漫长的排队等待。就像在超市收银台，前面推着满当当两辆购物车的人在慢吞吞结账，而你手里只拿着一瓶可乐，却不得不等他半个小时。

---

## 四、算法演进二：SJF（最短作业优先）

为了解决护航效应，运筹学与调度理论给出了最直观的解法：**SJF（Shortest Job First）**。
原则非常朴素：**优先调度运行时间最短的作业**。

### 1. SJF 消除护航效应
同样是 A（100s）、B（10s）、C（10s）在 $T=0$ 同时到达。
SJF 选择先运行 B，再运行 C，最后运行 A：

```
时间轴 (秒):
0    10   20                                                120
[ B  ][ C ][                       A                        ]
```

- 作业 B：$T_{\text{completion}} = 10 \implies T_{\text{turnaround}} = 10$
- 作业 C：$T_{\text{completion}} = 20 \implies T_{\text{turnaround}} = 20$
- 作业 A：$T_{\text{completion}} = 120 \implies T_{\text{turnaround}} = 120$

$$\text{Avg Turnaround} = \frac{10 + 20 + 120}{3} = 50\text{s}$$

平均周转时间从 **$110\text{s}$ 暴跌至 $50\text{s}$**，性能提升超过一倍！
在假设 2（同时到达）和假设 3（非抢占）依然成立的前提下，数学上可以严格证明：**SJF 是绝对最优（Optimal）的调度算法**。

### 2. 放宽假设 2：作业到达时间不同 —— SJF 的重蹈覆辙
然而现实中任务不是排队买票准点进场的。我们**放宽假设 2**：允许作业在任意不同时间到达。

考察如下场景：
- 作业 A 在 $T=0$ 到达，需运行 $100\text{s}$；
- 作业 B 和 C 在 $T=10$ 到达，各需运行 $10\text{s}$；
- 此时依然遵守假设 3（非抢占式调度：作业一旦开始，不可被打断）。

甘特图如下：

```
时间轴 (秒):
0         10                                      100       110       120
[   A(前10s) ... 依然被 A 霸占 CPU直到完成          ][   B    ][   C    ]
          ▲
      B, C 到达 (但 A 已在运行，且非抢占)
```

因为 SJF 是非抢占式的，当 B 和 C 在 $T=10$ 到达时，A 已经在 CPU 上运行了。调度器不能强行拽下 A，只能眼睁睁看着 A 把剩下的 $90\text{s}$ 跑完！
- 作业 A：$T_{\text{turnaround}} = 100 - 0 = 100$
- 作业 B：$T_{\text{turnaround}} = 110 - 10 = 100$
- 作业 C：$T_{\text{turnaround}} = 120 - 10 = 110$

$$\text{Avg Turnaround} = \frac{100 + 100 + 110}{3} = 103.33\text{s}$$

护航效应再次卷土重来！即使 B 和 C 很短，它们依然因为“来晚了一步”被大作业 A 生生堵死。

---

## 五、算法演进三：STCF（最短剩余时间优先 / 抢占式 SJF）

问题出在假设 3（非抢占）。
在现代操作系统中，我们有了硬件时钟中断和上下文切换机制，操作系统完全具备打断当前进程的能力。
因此，我们**放宽假设 3**：允许抢占（Preemption）！

将抢占引入 SJF，就诞生了 **STCF（Shortest Time-to-Completion First）**，有时也被称为 **PSJF（Preemptive Shortest Job First）**。

### 1. STCF 调度推演
规则：每当有新作业到达就绪队列时，调度器比较**当前正在运行作业的剩余所需时间**与**新作业的所需时间**。谁的剩余时间短，就调度谁。

让我们重新推演上面的场景：
1. $T=0$：只有 A 到达（需运行 100s），A 独占 CPU 开始运行；
2. $T=10$：
   - A 已经运行了 10s，**A 的剩余时间为 $90\text{s}$**；
   - 此时 B 和 C 到达，**B 仅需 $10\text{s}$，C 仅需 $10\text{s}$**；
   - 比较剩余时间：$10\text{s} < 90\text{s}$！调度器立刻触发上下文切换，**抢占 A**，将 CPU 交给 B；
3. $T=20$：B 运行完毕，退出系统。队列中剩下 C（需 10s）和 A（剩 90s），调度器选择 C；
4. $T=30$：C 运行完毕，退出系统。调度器重新唤醒 A，A 跑完剩余的 90s，最终在 $T=120$ 结束。

甘特图如下：

```
时间轴 (秒):
0         10        20        30                                                120
[    A    ][   B    ][   C    ][                       A (继续跑完剩余 90s)       ]
```

计算 STCF 的周转时间：
- 作业 A：$T_{\text{completion}} = 120, T_{\text{arrival}} = 0 \implies T_{\text{turnaround}} = 120 - 0 = 120\text{s}$
- 作业 B：$T_{\text{completion}} = 20, T_{\text{arrival}} = 10 \implies T_{\text{turnaround}} = 20 - 10 = 10\text{s}$
- 作业 C：$T_{\text{completion}} = 30, T_{\text{arrival}} = 10 \implies T_{\text{turnaround}} = 30 - 10 = 20\text{s}$

$$\text{Avg Turnaround} = \frac{120 + 10 + 20}{3} = 50\text{s}$$

平均周转时间再次降到了极速的 **$50\text{s}$**！
> **调度定理**：  
> 在作业运行时间已知（假设 5 成立）的前提下，**STCF 是能够最小化平均周转时间的全局最优算法**。

---

## 六、新维度的危机：响应时间与 Round Robin（时间片轮转）

如果我们的世界只有批处理任务（比如晚上离线计算财务报表），那么 STCF 已经无懈可击。
但是，现代操作系统的用户交互模型彻底颠覆了这一切。

### 1. STCF 在交互体验上的致命缺陷
让我们用响应时间指标（$T_{\text{response}} = T_{\text{firstrun}} - T_{\text{arrival}}$）来审视上面的 STCF：
- 假设作业 A、B、C 都是需要运行 5s 的终端交互程序，同时在 $T=0$ 到达。
- STCF 严格按照 A（0~5s）、B（5~10s）、C（10~15s）运行。
- A 的响应时间：$0 - 0 = 0\text{s}$（秒开，体验极佳）；
- B 的响应时间：$5 - 0 = 5\text{s}$（等待 5 秒才开始响应输入）；
- C 的响应时间：$10 - 0 = 10\text{s}$（用户按了键盘，屏幕冻结 10 秒毫无反应！）。

平均响应时间为：$\frac{0 + 5 + 10}{3} = 5\text{s}$。如果前面堵了长作业，后面的作业响应时间甚至会无限期恶化。

### 2. Round Robin（RR / 时间片轮转）的设计哲学
为了解决交互响应迟钝的问题，计算机先驱们发明了 **Round Robin（RR）** 调度算法。
其核心思想是：**不再让任何作业一口气运行到结束，而是给每个作业分配一个极短的“时间片”（Time Slice / Scheduling Quantum），轮流分享 CPU**。

假设作业 A、B、C 各自需要运行 $5\text{s}$，全部在 $T=0$ 到达。我们设置时间片为 **$1\text{s}$**：

```
时间轴 (秒):
0   1   2   3   4   5   6   7   8   9  10  11  12  13  14  15
[ A ][ B ][ C ][ A ][ B ][ C ][ A ][ B ][ C ][ A ][ B ][ C ][ A ][ B ][ C ]
```

计算每个作业的首次运行时间：
- A 首次运行于 $T=0 \implies T_{\text{response}} = 0 - 0 = 0$
- B 首次运行于 $T=1 \implies T_{\text{response}} = 1 - 0 = 1$
- C 首次运行于 $T=2 \implies T_{\text{response}} = 2 - 0 = 2$

$$\text{Avg Response (RR)} = \frac{0 + 1 + 2}{3} = 1\text{s}$$

对比之下：
- STCF 的平均响应时间是 **$5\text{s}$**；
- RR 的平均响应时间骤降至 **$1\text{s}$**！系统的交互流畅度获得了质的飞跃。

### 3. 时间片长度的博弈权衡（Trade-off）
时间片的大小是 RR 算法最敏感的调节旋钮：
- **时间片过大**：如果时间片设为 $100\text{s}$，RR 就直接退化成了 FIFO，响应时间再次恶化；
- **时间片过小**：如果时间片设为 $1\text{ms}$，响应时间虽然极短，但**上下文切换的固定开销（Overhead）将反噬系统**！

> **深度剖析：上下文切换的隐性成本**  
> 上下文切换不仅仅是执行几十条汇编指令保存那十几个通用寄存器（显式成本，约几微秒）。  
> 它的最大杀手是**冷缓存效应（Cache Thrashing / Cache Pollution）**：  
> 当进程 A 在 CPU 上全速运行时，CPU 的 L1/L2/L3 硬件数据缓存和 TLB（页表转换缓存）里填满了 A 的热点数据。一旦强行切换到 B，B 会把 A 的缓存全部冲掉并重新加载自己的数据。当 1ms 后又切回 A 时，A 面临全盘 Cache Miss，CPU 必须停滞（Stall）去等待慢速内存！  
> 因此，操作系统工程实践中，时间片通常设定在 **$10\text{ms} \sim 100\text{ms}$** 之间，以充分分摊（Amortize）切换成本。

### 4. 鱼与熊掌：周转时间与响应时间的零和博弈
我们回头再看看 RR 下 A、B、C 的**周转时间**：
- A 在 $T=13$ 跑完最后一个时间片结束：$T_{\text{turnaround}} = 13$
- B 在 $T=14$ 跑完最后一个时间片结束：$T_{\text{turnaround}} = 14$
- C 在 $T=15$ 跑完最后一个时间片结束：$T_{\text{turnaround}} = 15$

$$\text{Avg Turnaround (RR)} = \frac{13 + 14 + 15}{3} = 14\text{s}$$

而在 SJF/STCF 下，平均周转时间是 $\frac{5 + 10 + 15}{3} = 10\text{s}$！  
在周转时间维度上，RR 比 SJF 慢了整整 $40\%$。

**本质原因在于**：RR 试图把所有进程的生命周期拉长，让大家一起慢慢往前挪，导致几乎所有进程都在最后关头才扎堆结束。

| 调度算法 | 优化目标 | 响应时间（交互体验） | 周转时间（吞吐效率） |
| :--- | :--- | :--- | :--- |
| **SJF / STCF** | 追求最高周转率 | 极差（短作业等前面，长作业受饥饿） | **理论最优** |
| **Round Robin** | 追求极致响应与公平 | **极佳（快速轮转分时）** | 很差（延长整体完工期） |

这正是计算机体系结构中经典的 **“No Free Lunch（天下没有免费的午餐）”** 原则。

---

## 七、放宽假设 4：结合 I/O 时的 CPU 与外设重叠

真实世界里的程序不可能只占用 CPU 做纯数学计算。它们要读写磁盘、接收网卡数据、等待用户敲击回车。
现在我们**放宽假设 4**：作业会发起 I/O 操作。

### 1. 进程状态机与阻塞（Blocked）
根据我们在 [第 4 章：进程模型](/books/ostep-ch04-process) 中学的知识：
当一个正在运行（RUNNING）的进程向内核发起磁盘读取（如 `read(fd, buf, size)`）时，由于磁盘是毫秒级的慢速设备，内核会立刻将该进程的状态设置为 **阻塞（BLOCKED）**，并移入对应 I/O 设备的等待队列。

此时，**该进程不再占用 CPU，CPU 处于空闲状态！**

### 2. 调度重叠（Overlap）的威力
假设有两个作业 A 和 B，各需要 $50\text{ms}$ 的 CPU 时间：
- **作业 A**：每进行 $10\text{ms}$ 的计算，就发起一次耗时 $10\text{ms}$ 的磁盘 I/O 操作；
- **作业 B**：是一个纯算任务，需要整整跑 $50\text{ms}$ 的 CPU。

#### 错误做法：没有利用重叠的串行执行
如果不做任何状态细分，傻傻地把 A 作为一个整体跑完再跑 B：

```
时间 (ms): 0    10   20   30   40   50   60   70   80   90   100       150
CPU:      [ A1 ][空闲][ A2 ][空闲][ A3 ][空闲][ A4 ][空闲][ A5 ][   B 一直纯算 ...  ]
I/O:            [IO1]     [IO2]     [IO3]     [IO4]     [IO5]
```
CPU 有接近一半的时间在毫无意义地等待磁盘 I/O！

#### 正确做法：STCF 视角下的子作业（Sub-job）拆解
操作系统调度器将作业 A 视为**五个连续的、每个耗时仅为 $10\text{ms}$ 的独立子任务（Sub-jobs）**！
当 A 发起 I/O 进入 BLOCKED 状态时，调度器发现就绪队列中只有 B 可用，于是立刻将 CPU 调度给 B 运行。
当 A 的磁盘 I/O 中断返回时，硬件触发中断例程，内核将 A 重新挪回 READY 队列。按照 STCF 原则，A 下一个子任务只需要 $10\text{ms}$，短于 B 的剩余时间，于是抢占 B 继续让 A 运行！

甘特图如下：

```
时间 (ms): 0    10   20   30   40   50   60   70   80   90   100
CPU:      [ A1 ][ B1 ][ A2 ][ B2 ][ A3 ][ B3 ][ A4 ][ B4 ][ A5 ][ B5 跑完剩余 ]
I/O:            [IO1]     [IO2]     [IO3]     [IO4]     [IO5]
```

通过重叠（Overlap）：
- **CPU 利用率直接拉满到 100%**；
- 系统的总体吞吐量提升了一倍；
- 作业 A 和作业 B 并驾齐驱，实现了计算流水线的高效饱满运转。

---

## 八、最后的死穴：神谕假设与现实的鸿沟

到目前为止，我们已经成功击碎了前 4 个不切实际的假设：
- 允许作业时长不同（打破假设 1）；
- 允许作业不同时间到达（打破假设 2）；
- 允许时钟中断强行抢占（打破假设 3）；
- 允许作业穿插 I/O 并行重叠（打破假设 4）。

然而，悬在所有调度算法头顶的达摩克利斯之剑是 **假设 5：神谕假设（Oracle Assumption）** —— 调度器提前知道每个作业未来要跑多久。

现实是残酷的：
> **当一个用户在终端敲下 `./my_program` 并按下回车时，操作系统根本没有任何水晶球能预测它会运行 5 毫秒还是 5 天！**

在不知道作业长度的情况下：
- 我们根本无法应用 SJF 或 STCF；
- 如果盲目使用 RR，周转时间又会全面崩溃；
- 恶意程序甚至可以故意伪造细碎的 I/O 来独占 CPU。

**我们如何在完全不知道未来的前提下，设计出一个既能像 SJF/STCF 一样拥有极致周转时间，又能像 RR 一样拥有极致响应时间的真正现代调度器？**

这就是全书下一章（[第 8 章：多级反馈队列 MLFQ](/books/ostep-ch08-mlfq)）将要破解的旷世谜题 —— **用历史预测未来的艺术**！

---

## 九、OSTEP 官方仿真模拟器（`scheduler.py`）动手实验

OSTEP 配套了非常生动的 Python 调度模拟器。进入仓库中的 `cpu-sched` 目录：

### 1. 验证 FIFO 的护航效应
运行 3 个作业，长度分别为 100、10、10，采用 FIFO 策略：

```bash
python3 scheduler.py -p FIFO -j 3 -l 100,10,10 -c
```

模拟器终端输出的甘特图与统计结果：
```text
Execution trace:
  [ time   0 ] Run job 0 for 100.00 secs (DONE at 100.00)
  [ time 100 ] Run job 1 for 10.00 secs (DONE at 110.00)
  [ time 110 ] Run job 2 for 10.00 secs (DONE at 120.00)

Final statistics:
  Job   0 -- Response: 0.00  Turnaround 100.00  Wait 0.00
  Job   1 -- Response: 100.00  Turnaround 110.00  Wait 100.00
  Job   2 -- Response: 110.00  Turnaround 120.00  Wait 110.00

  Average -- Response: 70.00  Turnaround 110.00  Wait 70.00
```
清晰地复现了我们理论推导的 $110\text{s}$ 平均周转时间！

### 2. 验证 SJF 的优化效果
换成 `-p SJF`：

```bash
python3 scheduler.py -p SJF -j 3 -l 100,10,10 -c
```

输出：
```text
Execution trace:
  [ time   0 ] Run job 1 for 10.00 secs (DONE at 10.00)
  [ time  10 ] Run job 2 for 10.00 secs (DONE at 20.00)
  [ time  20 ] Run job 0 for 100.00 secs (DONE at 120.00)

Final statistics:
  Average -- Response: 10.00  Turnaround 50.00  Wait 10.00
```
平均周转时间瞬间骤降到 $50\text{s}$。

### 3. 验证 Round Robin 在响应时间上的碾压优势
测试三个长度为 5s 的作业，在时间片为 1s 下的 RR 表现：

```bash
python3 scheduler.py -p RR -q 1 -j 3 -l 5,5,5 -c
```

```text
Final statistics:
  Job   0 -- Response: 0.00  Turnaround 13.00  Wait 8.00
  Job   1 -- Response: 1.00  Turnaround 14.00  Wait 9.00
  Job   2 -- Response: 2.00  Turnaround 15.00  Wait 10.00

  Average -- Response: 1.00  Turnaround 14.00  Wait 9.00
```
平均响应时间仅需 **$1.00\text{s}$**！理论与仿真代码完全契合。

---

## 十、本章核心灵魂自测

在进入 MLFQ 之前，请确保你能彻底吃透以下 3 个核心问答：

1. **为什么说周转时间（Turnaround Time）和公平性（Fairness）在调度器中常常不可兼得？**  
   *答案核心*：SJF 和 STCF 为了追求最优的平均周转时间，会毫不留情地让长作业无限期等待短作业先跑完，这在短作业源源不断到达时会导致长作业严重“饥饿（Starvation）”，极度不公平。而完全追求公平轮转的 Round Robin 会让所有任务平均受损，导致整体完工周转时间全面拖慢。

2. **在实际操作系统工程中，能否将 RR 的时间片设置得无限小（比如 $10\text{ns}$）以实现极致平滑的响应？**  
   *答案核心*：绝对不行。因为硬件上下文切换包含保存/恢复寄存器的硬开销，以及最致命的 CPU 缓存（L1/L2/L3）和 TLB 局部性被冲刷污染的软开销。时间片过小会导致 CPU 把绝大部分算力浪费在上下文切换和重填 Cache 的停顿上，有效计算吞吐量归零。

3. **如果一个作业既进行计算又进行大量 I/O，为什么将其拆分为子作业（Sub-jobs）能显著提升交互性？**  
   *答案核心*：因为在每次 I/O 阻塞前的那一小段 CPU 计算（CPU Burst）通常极短（可能只有几毫秒）。抢占式调度器将其视作一个独立的短作业，能在短时间内迅速调度它运行并发出下一波 I/O，从而极快地完成交互响应，并让 CPU 与 I/O 硬件保持并行。

---

## 总结与下一步

在本章中，我们完成了 CPU 调度理论的奠基：
- 梳理了**周转时间**与**响应时间**两个核心矛盾指标；
- 推导了从 **FIFO $\to$ SJF $\to$ STCF $\to$ Round Robin** 的算法演化路径；
- 发现了没有“神谕预知未来”的根本难题。

下一篇，我们将正式揭开现代操作系统中最著名的调度机制 —— **[OSTEP 第 8 章：多级反馈队列（MLFQ）的设计哲学与防作弊规则](/books/ostep-ch08-mlfq)**，敬请期待！
