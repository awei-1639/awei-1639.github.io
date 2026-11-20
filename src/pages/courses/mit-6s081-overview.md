---
layout: '../../layouts/Post.astro'
title: 'MIT 6.S081 课程概览与 Lab 攻略总纲'
date: '2025-11-19'
tags: ['MIT', '6.S081', 'xv6', 'Lab']
description: '基于 xv6 教学内核的 MIT 经典操作系统工程课总览与学习策略。'
---

## 课程简介

**MIT 6.S081: Operating System Engineering**（现编号 6.1810）是 MIT 的本科操作系统课程，由 Frans Kaashoek 和 Robert Morris 主讲。课程围绕 **xv6**——一个用 C 语言为 RISC-V 编写的教学用 Unix 内核展开。

- 课程主页：[pdos.csail.mit.edu/6.S081/](https://pdos.csail.mit.edu/6.S081/)
- xv6 源码：约 1 万行 C，可能是世界上最适合阅读的操作系统源码
- 所有材料（讲义、录像、Lab）公开免费

## 为什么推荐这门课

1. **每个 Lab 都在改真实内核代码**——不是写模拟器、不是做选择题
2. **xv6 足够小**——1 万行 C 代码你可以完整读懂
3. **xv6 足够真实**——进程、虚拟内存、中断、文件系统、管道，一个不缺
4. **与 OSTEP 完美互补**——OSTEP 讲理论，6.S081 Lab 让你实操

## Lab 全览

以 2021 版为例（最经典的版本），共 11 个 Lab：

| Lab | 名称 | 核心任务 |
|-----|------|---------|
| 0 | Utilities | 实现 `sleep`、`pingpong`、`primes`、`find`、`xargs` 等用户态工具 |
| 1 | System calls | 添加 `trace` 和 `sysinfo` 系统调用 |
| 2 | Page tables | 打印页表、实现每进程内核页表 |
| 3 | Traps | 实现 backtrace、用户态定时器（sigalarm） |
| 4 | Lazy allocation | 实现 sbrk 的惰性页分配 |
| 5 | Copy-on-Write fork | 实现写时复制的 fork |
| 6 | Multithreading | 用户态线程切换、使用 barrier |
| 7 | Networking | 实现 E1000 网卡驱动 |
| 8 | Locks | 优化内核锁粒度（内存分配器、buffer cache） |
| 9 | File system | 扩展 xv6 文件系统：大文件支持 + 符号链接 |
| 10 | mmap | 实现内存映射文件 |

## 学习建议

### 前置知识
- **C 语言**：指针、结构体、位运算要熟练
- **基本数据结构**：链表、哈希表
- **CS:APP 前几章**：了解内存布局、汇编基础会很有帮助（非必须但强烈推荐）

### 推荐学习节奏

```
第 1-2 周：看 Lecture 1-5 + 读 xv6 book 第 1-2 章 + Lab 0-1
第 3-4 周：看 Lecture 6-10 + 读 xv6 book 第 3 章 + Lab 2-4
第 5-6 周：看 Lecture 11-14 + 读 xv6 book 第 4 章 + Lab 5-6
第 7-8 周：看 Lecture 15-20 + 读 xv6 book 第 5-8 章 + Lab 7-10
```

### 卡住了怎么办
1. **先读 xv6 源码**——Lab 要求你改的文件，先完整读一遍现有实现
2. **读 xv6 book 对应章节**——比 Lecture 更详细
3. **用 GDB 调试**——`make qemu-gdb` 然后用 GDB 单步跟踪内核执行
4. **不要直接看答案**——卡 2-3 天是正常的，这个过程本身就是学习

## 与其他课程的对比

| | MIT 6.S081 | NJU 蒋炎岩 OS | 清华 rCore |
|--|-----------|-------------|-----------|
| 语言 | C | C | Rust |
| 内核 | xv6 (RISC-V) | AbstractMachine | rCore (RISC-V) |
| 侧重 | 经典 Unix 内核工程 | "程序即状态机"的理论视角 | 现代语言 + OS 结合 |
| 适合 | 想扎实理解 Unix 内核 | 想从不同角度理解 OS 本质 | 想学 Rust + OS |

这些课程并不互斥。最推荐的组合是**先跟 6.S081，再看蒋炎岩的课获得不同视角**。

---

后续文章会逐个 Lab 详细解析，敬请关注。
