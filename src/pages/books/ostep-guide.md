---
layout: '../../layouts/Post.astro'
title: 'OSTEP 导读：为什么这是最好的 OS 入门书'
date: '2025-11-19'
tags: ['OSTEP', '入门', '教材']
description: 'Operating Systems: Three Easy Pieces 导读与阅读指引。'
---

## 这本书是什么

**Operating Systems: Three Easy Pieces**（简称 OSTEP）由 Remzi H. Arpaci-Dusseau 和 Andrea C. Arpaci-Dusseau 编写，是威斯康星大学麦迪逊分校的本科操作系统教材。全书免费在线阅读：[ostep.org](https://pages.cs.wisc.edu/~remzi/OSTEP/)。

与传统教科书不同，OSTEP 的写作风格像是一位耐心的老师在跟你对话——每一章开头都会抛出一个具体问题（Crux of the Problem），然后一步步带你推导出答案。

## 全书结构

OSTEP 围绕操作系统的三大核心主题展开：

### 一、虚拟化（Virtualization）

| 章节 | 核心内容 |
|------|---------|
| 进程 (Ch 4-6) | 什么是进程、进程 API、受限直接执行 |
| 调度 (Ch 7-10) | FIFO、SJF、MLFQ、彩票调度、多处理器调度 |
| 内存虚拟化 (Ch 13-24) | 地址空间、地址转换、分段、分页、TLB、多级页表、交换 |

这一部分是全书最长的，也是最基础的。建议逐章细读，每章末尾的模拟器（homework simulation）一定要做。

### 二、并发（Concurrency）

| 章节 | 核心内容 |
|------|---------|
| 线程 (Ch 26-27) | 线程 API、锁 |
| 锁的实现 (Ch 28) | 自旋锁、Test-and-Set、Compare-and-Swap、Ticket Lock |
| 条件变量 (Ch 30) | 生产者-消费者问题 |
| 信号量 (Ch 31) | 用信号量实现锁和条件变量 |
| 并发 bug (Ch 32-33) | 死锁、非死锁 bug |

并发部分偏理论，但配合 xv6 的锁实现来读效果更好。

### 三、持久化（Persistence）

| 章节 | 核心内容 |
|------|---------|
| I/O 设备 (Ch 36) | I/O 架构、中断 vs 轮询、DMA |
| 磁盘 (Ch 37) | 磁盘调度算法 |
| 文件系统 (Ch 39-42) | VSFS、FFS、日志、LFS |
| 数据完整性 (Ch 45) | RAID、校验和 |

持久化部分对理解文件系统至关重要，是做 xv6 文件系统 Lab 的前置知识。

## 怎么读最有效

1. **别跳章**：三个部分有内在递进关系，尤其是虚拟化部分
2. **做模拟器作业**：每章末尾的 homework（simulation）是精华所在，它们让你亲手验证算法行为
3. **搭配 MIT 6.S081**：OSTEP 提供理论，6.S081 的 Lab 提供实战，两者互补效果极佳
4. **先通读再精读**：第一遍可以快速浏览建立全景认知，第二遍带着 Lab 任务精读相关章节

## 适合谁

- **零基础入门**：有基本 C 语言和数据结构知识即可
- **科班补课**：比恐龙书更易读，适合重新系统学习
- **面试准备**：但这不是面试突击书——它教你真正理解概念，而不是背答案

## 与其他教材的关系

> OSTEP 是起点，不是终点。读完 OSTEP 你会理解 OS 的核心概念，
> 但要真正掌握，还需要搭配动手项目（xv6、blog_os）和进阶阅读（Linux 内核）。

下一篇我们来看 MIT 6.S081 课程，那是把 OSTEP 理论转化为实战能力的最佳路径。
