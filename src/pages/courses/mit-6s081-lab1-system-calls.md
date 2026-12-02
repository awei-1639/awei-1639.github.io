---
layout: '../../layouts/Post.astro'
title: '深入内核态第一战：MIT 6.S081 Lab 1 System Calls 源码级全解'
date: '2025-11-20'
tags: ['MIT 6.S081', 'xv6', 'System Calls', '内核源码', 'Lab 1']
description: '从用户态 ecall 到内核表驱动分发！手把手带你在 xv6 中实现 trace 与 sysinfo，彻底搞懂系统调用的穿透链路与 copyout 内存安全。'
---

## 一、写在前面：穿越用户态与内核态的“楚河汉界”

在前面的 [Lab 0: Utilities](/projects/xv6-lab0-utilities) 中，我们调用的 `fork()`、`pipe()`、`read()` 都发生在**用户态（User Mode）**。

但操作系统究竟是如何阻止一个恶意用户程序直接读写硬盘扇区、或者直接篡改物理内存的？
答案就是：**特权级隔离（Privilege Levels）与系统调用（System Calls）**。

在 RISC-V 架构中，CPU 至少有两种运行模式：
- **U-Mode (User Mode，用户态)**：处于受限环境，无法执行诸如配置页表（写 `satp` 寄存器）、关中断（写 `sstatus` 寄存器）等特权指令；
- **S-Mode (Supervisor Mode，内核态)**：拥有对全部硬件外设与特权控制寄存器的无限制访问权。

**系统调用就是用户态向内核态发起请求的唯一法定通道。**  
本文将深入解析 xv6 处理系统调用的完整底层链路，并带你手把手实现 Lab 1 的两个核心任务：`trace` 与 `sysinfo`。

---

## 二、全景透视：一个系统调用的“穿梭之旅”

当一个 C 语言程序调用 `trace(32)` 时，底层究竟经历了哪些环节？

```
【用户空间】
1. user/trace.c         ──> 调用用户态函数 trace(mask)
2. user/usys.S          ──> 将系统调用号 SYS_trace 放入 a7 寄存器，执行 ecall 汇编指令
                             │
───────────── 硬件特权级跃迁 (U-Mode ──> S-Mode) ─────────────
                             ▼
【内核空间】
3. kernel/trampoline.S  ──> uservec: 保存全部用户通用寄存器到 trapframe，切换 satp 与内核栈 sp
4. kernel/trap.c        ──> usertrap(): 读取 scause 确认是系统调用 (cause == 8)
5. kernel/syscall.c     ──> syscall(): 从 p->trapframe->a7 取出调用号，查表分发执行
6. kernel/sysproc.c     ──> sys_trace(): 取出参数并设置 p->trace_mask
                             │
───────────── 恢复上下文并从内核态返回 (S-Mode ──> U-Mode) ─────────────
                             ▼
7. kernel/trampoline.S  ──> userret: 切回用户页表，从 trapframe 恢复寄存器，执行 sret 返回用户态
```

### 关键细节剖析（看懂 `trampoline.S` 才算真懂 xv6 系统调用）：
1. **`ecall` 指令**：这是 RISC-V 硬件提供的一条特殊指令。当 CPU 执行 `ecall` 时，会提升特权级为 S-Mode、将当前用户 `PC` 存入 `sepc`、关闭中断并强制跳转到 `stvec` 指向的 `uservec`。
2. **为什么必须有 `trampoline.S` 和 `sscratch`？**  
   **因为 `ecall` 不会切换页表寄存器 `satp`！** 刚进入 `uservec` 的那几条汇编指令，CPU 依然在使用**用户页表**！如果内核把 `uservec` 放在普通内核虚拟地址上，跳转瞬间就会因用户页表里没有映射而触发缺页崩溃。  
   因此 xv6 的解法是：把 `trampoline` 这 1 页代码映射到**用户页表和内核页表中完全相同的最高虚拟地址（`TRAMPOLINE`）**，并把 `p->trapframe` 紧挨着映射在它下方（`TRAPFRAME`）；`uservec` 入口靠硬件暂存寄存器 `sscratch`（`csrrw a0, sscratch, a0`）在不弄脏任何通用寄存器的前提下拿到 `TRAPFRAME` 地址，先把全部用户寄存器存进去，**再把 `sp` 切成 `trapframe->kernel_sp`、把 `satp` 切成内核页表 `trapframe->kernel_satp`**，这才算真正安稳踏入内核！
3. **`a7` 与参数寄存器**：系统调用编号固定存放在 `a7`；第 1 至第 6 个参数依次放在 `a0` ~ `a5`；返回值写回 `p->trapframe->a0` 中。

---

## 三、Task 1: 系统调用跟踪（trace）

### 1. 任务目标
编写一个系统调用 `int trace(int mask)`，它接收一个位掩码（mask），指定需要追踪哪些系统调用。当该进程（或其随后 `fork` 出的子进程）执行被指定的系统调用时，内核需要打印出如下格式的日志：

```text
<pid>: syscall <syscall_name> -> <return_value>
```

例如，`trace 32 grep hello README`，由于 `32` 是 `1 << SYS_read`，内核会打印出所有 `read` 系统调用的执行结果。

---

### 2. 核心代码改造步骤

#### 步骤一：在 `struct proc` 中增加追踪掩码
打开 `kernel/proc.h`，在进程控制块中增加一个整型变量记录掩码：

```c
// kernel/proc.h
struct proc {
  struct spinlock lock;
  // ... 其他字段不变
  int trace_mask;              // 新增：记录当前进程跟踪的系统调用掩码
};
```

#### 步骤二：在 `fork()` 时子进程继承掩码
Unix 进程模型中，子进程必须继承父进程的运行上下文。打开 `kernel/proc.c`，在 `fork()` 函数为子进程复制字段处添加：

```c
// kernel/proc.c -> fork()
np->trace_mask = p->trace_mask;  // 将父进程的 trace_mask 拷贝给子进程
```

#### 步骤三：在 `kernel/sysproc.c` 中实现 `sys_trace()`
内核需要从用户态传来的参数中取出 `mask` 并赋值给当前进程：

```c
// kernel/sysproc.c
uint64
sys_trace(void)
{
  int mask;
  // 使用 argint 获取第 0 个整型参数
  if(argint(0, &mask) < 0)
    return -1;
  myproc()->trace_mask = mask;
  return 0;
}
```

#### 步骤四：在 `kernel/syscall.c` 中完善系统调用表与打印逻辑
我们需要建立一个“系统调用编号到函数名字符串”的映射表，并在每次系统调用执行完毕后，检查是否需要打印：

```c
// kernel/syscall.c

// 1. 外部声明 sys_trace
extern uint64 sys_trace(void);

// 2. 添加到函数指针数组
static uint64 (*syscalls[])(void) = {
[SYS_fork]    sys_fork,
[SYS_exit]    sys_exit,
// ...
[SYS_trace]   sys_trace,  // 新增
};

// 3. 新增系统调用名称字符串数组
static char *syscall_names[] = {
[SYS_fork]    "fork",
[SYS_exit]    "exit",
[SYS_wait]    "wait",
[SYS_pipe]    "pipe",
[SYS_read]    "read",
[SYS_kill]    "kill",
[SYS_exec]    "exec",
[SYS_fstat]   "fstat",
[SYS_chdir]   "chdir",
[SYS_dup]     "dup",
[SYS_getpid]  "getpid",
[SYS_sbrk]    "sbrk",
[SYS_sleep]   "sleep",
[SYS_uptime]  "uptime",
[SYS_open]    "open",
[SYS_write]   "write",
[SYS_mknod]   "mknod",
[SYS_unlink]  "unlink",
[SYS_link]    "link",
[SYS_mkdir]   "mkdir",
[SYS_close]   "close",
[SYS_trace]   "trace",
};

// 4. 修改核心分发函数 syscall()
void
syscall(void)
{
  int num;
  struct proc *p = myproc();

  num = p->trapframe->a7;
  if(num > 0 && num < NELEM(syscalls) && syscalls[num]) {
    // 执行具体系统调用，并将返回值存入 a0
    p->trapframe->a0 = syscalls[num]();

    // 检查是否命中跟踪掩码 (1 << num)
    if((p->trace_mask & (1 << num)) != 0) {
      printf("%d: syscall %s -> %d\n",
             p->pid, syscall_names[num], p->trapframe->a0);
    }
  } else {
    printf("%d %s: unknown sys call %d\n",
            p->pid, p->name, num);
    p->trapframe->a0 = -1;
  }
}
```

#### 步骤五：注册头文件与存根
- `kernel/syscall.h`：增加 `#define SYS_trace 22`
- `user/user.h`：增加声明 `int trace(int);`
- `user/usys.pl`：末尾追加 `entry("trace");`

编译并在终端测试：
```bash
$ trace 32 grep hello README
3: syscall read -> 1023
3: syscall read -> 961
3: syscall read -> 0
```
打印完全符合预期，Task 1 通关！

---

## 四、Task 2: 系统状态监控（sysinfo）

### 1. 任务目标
实现系统调用 `int sysinfo(struct sysinfo *info)`，它将当前系统的两项健康状态指标写入用户传入的结构体指针中：
- `freemem`：当前空闲的物理内存大小（以**字节**为单位）；
- `nproc`：当前状态不为 `UNUSED` 的活跃进程总数。

---

### 2. 深入剖析：为什么内核不能直接 `*info = my_info`？
在用户态程序里，我们可以直接通过指针写入数据。但在内核态，**绝对不能直接解引用用户传入的虚拟地址**！

原因有两点：
1. **页表与地址空间不同**：用户传入的指针 `uaddr` 是基于**用户页表（`p->pagetable`）**映射的虚拟地址；而内核运行在**内核页表（`kernel_pagetable`）**下，里面根本没有映射用户的堆/栈虚拟地址，直接解引用会触发内核缺页 Panic；
2. **安全隔离防御（防止“借刀杀人”写穿内核）**：恶意用户程序完全可以故意把内核空间某个关键地址当作 `info` 指针传给系统调用。如果内核不加校验直接写入，等于替黑客篡改了内核自身内存！

因此，xv6 提供了核心安全搬运函数：
```c
int copyout(pagetable_t pagetable, uint64 dstva, char *src, uint64 len)
```
**`copyout` 的底层做法**：它在内核里用软件手动遍历一次目标进程的用户页表（调用 `walkaddr(pagetable, dstva)`），**严格检查该页的 `PTE_V`（有效）和 `PTE_U`（确实允许用户态访问）标志位**，拿到对应的真实物理地址 `pa`（在 xv6 内核页表中物理地址是直接恒等映射的），再把内核栈上的数据按字节 `memmove` 过去。

---

### 3. 核心功能实现

#### 统计一：计算空闲物理内存字节数
物理内存在 xv6 中采用**嵌入式空闲链表** `kmem.freelist` 管理（这和《OSTEP》第 17 章讲的思路如出一辙——空闲链表节点 `struct run` 直接借用空闲物理页自身的头部 8 字节存储 `next` 指针，不额外浪费一字节元数据！），每个节点代表一个 4KB（`PGSIZE`）大小的空闲物理页。
我们在 `kernel/kalloc.c` 中添加函数：

```c
// kernel/kalloc.c
uint64
count_free_mem(void)
{
  struct run *r;
  uint64 count = 0;

  acquire(&kmem.lock); // 访问全局空闲链表必须先加锁！
  r = kmem.freelist;
  while(r){
    count++;
    r = r->next;
  }
  release(&kmem.lock); // 统计完立即释放锁

  return count * PGSIZE; // 总页数乘以 4096 字节
}
```

#### 统计二：计算非 UNUSED 状态的进程数
xv6 的所有进程都存放在静态数组 `proc[NPROC]` 中。
我们在 `kernel/proc.c` 中添加函数：

```c
// kernel/proc.c
uint64
count_active_procs(void)
{
  struct proc *p;
  uint64 count = 0;

  for(p = proc; p < &proc[NPROC]; p++) {
    acquire(&p->lock);
    if(p->state != UNUSED) {
      count++;
    }
    release(&p->lock);
  }
  return count;
}
```

#### 实现核心系统调用 `sys_sysinfo()`
在 `kernel/sysproc.c` 中组装数据并安全拷贝回用户空间：

```c
// kernel/sysproc.c
#include "sysinfo.h"

// 外部声明刚刚写的两个统计函数
extern uint64 count_free_mem(void);
extern uint64 count_active_procs(void);

uint64
sys_sysinfo(void)
{
  uint64 uaddr;
  struct sysinfo sinfo;
  struct proc *p = myproc();

  // 获取用户传入的第 0 个 64 位指针参数
  if(argaddr(0, &uaddr) < 0)
    return -1;

  // 在内核栈上收集系统状态
  sinfo.freemem = count_free_mem();
  sinfo.nproc = count_active_procs();

  // 安全拷贝到用户虚拟空间
  if(copyout(p->pagetable, uaddr, (char *)&sinfo, sizeof(sinfo)) < 0)
    return -1;

  return 0;
}
```

#### 同步配置声明：
1. `kernel/syscall.h`：增加 `#define SYS_sysinfo 23`
2. `kernel/syscall.c`：在声明区和 `syscalls[]` 表中注册 `sys_sysinfo`
3. `user/user.h`：增加前置声明 `struct sysinfo;` 以及函数声明 `int sysinfo(struct sysinfo *);`
4. `user/usys.pl`：追加 `entry("sysinfo");`
5. `kernel/defs.h`：在 `kalloc.c` 和 `proc.c` 的声明区暴露 `count_free_mem` 与 `count_active_procs`

---

## 五、验证与全满分测试

在终端运行官方测试工具：

```bash
$ ./grade-lab-syscall
make[1]: Entering directory '...'
...
== Test trace 32 grep == 
  trace 32 grep: OK (1.1s) 
== Test trace all run == 
  trace all run: OK (1.0s) 
== Test trace children == 
  trace children: OK (15.5s) 
== Test sysinfotest == 
  sysinfotest: OK (2.6s) 
Score: 35/35
```

所有测试项全部亮起绿色 **OK**，满分 35 分收官！

---

## 六、复盘与总结

通过 Lab 1，你已经彻底拿下了操作系统核心的“进出门”机制：

1. **表驱动思想（Table-Driven）**：系统调用没有用成百上千个 `if-else`，而是用统一的 `syscalls[]` 函数指针数组统一派发；
2. **特权级是硬隔离**：用户态只能通过 `ecall` 发出申请，内核决定是否响应，任何参数（如内存地址）都必须经过校验；
3. **多核并发保护**：无论是统计内存还是统计进程，访问共享数据结构（`kmem.freelist` 和 `proc`）前**必须先上锁**，避免被其他 CPU 核心在并发时打乱数据。

下一个挑战是整个 6.S081 课程的第一次大考验 —— **Lab 2: Page Tables（多级页表机制）**。我们将在内核中亲手操作 MMU 与物理页，敬请期待！
