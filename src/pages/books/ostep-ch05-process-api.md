---
layout: '../../layouts/Post.astro'
title: 'OSTEP 第 5 章精读：进程 API 全解 —— 为什么 Unix 把创建进程拆成 fork 与 exec？'
date: '2025-11-20'
tags: ['OSTEP', '第5章', '进程API', 'fork', 'exec', 'wait', '重定向原理']
description: '彻底剖析 Unix 历史上最违反直觉、却又极其优雅的设计：深入拆解 fork() 返回两次的机制、wait() 阻塞与退出状态提取、exec() 的内存覆写，以及文件重定向与管道的底层实现。'
---

## 一、引言：Windows 与 Unix 的分水岭

在几乎所有现代操作系统中，创建并运行一个新程序都是最核心的操作。

- 在 **Windows** 中，微软提供了一个大包大揽的系统调用：`CreateProcess()`。这个函数极其庞大复杂，足足有 **10 个参数**，负责一步到位地指定可执行文件路径、命令行参数、安全属性、环境变量、当前目录以及启动标志；
- 而在 **Unix / Linux** 中，贝尔实验室的 Ken Thompson 与 Dennis Ritchie 却做出了一个看似反人类、违反直觉的设计：**将“创建进程”拆解为两个独立的系统调用 —— `fork()` 与 `exec()`，并配合 `wait()` 使用**。

刚接触 Unix C 语言编程的人往往会困惑：
> **为什么我们要先克隆出一个一模一样的当前进程（`fork`），然后再把克隆体脑子里的代码彻底抹去换成新程序（`exec`）？这难道不是多此一举脱裤子放屁吗？**

读完《OSTEP》第 5 章，你会被这个诞生于 50 年前的极简正交设计深深折服。这是计算机软件架构史上最伟大的设计典范之一。

---

## 二、`fork()` 系统调用：调用一次，返回两次的魔法

### 1. `p1.c` 经典示例剖析

我们直接来看原书中给出的第一个经典代码（`p1.c`）：

```c
// p1.c
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(int argc, char *argv[]) {
    printf("hello world (pid:%d)\n", (int) getpid());
    
    int rc = fork(); // 核心系统调用：分裂！
    
    if (rc < 0) {
        // fork 失败 (例如系统进程数耗尽)
        fprintf(stderr, "fork failed\n");
        exit(1);
    } else if (rc == 0) {
        // 子进程分支 (child process)
        printf("hello, I am child (pid:%d)\n", (int) getpid());
    } else {
        // 父进程分支 (parent process)
        printf("hello, I am parent of %d (pid:%d)\n", rc, (int) getpid());
    }
    return 0;
}
```

运行输出：
```text
hello world (pid:29146)
hello, I am parent of 29147 (pid:29146)
hello, I am child (pid:29147)
```
*(注意：有时子进程的输出可能在父进程之前打印，为什么？下文即刻揭晓)*

---

### 2. 深入显微镜：`fork()` 到底做了什么？

当 CPU 执行到 `int rc = fork();` 这一行指令时，操作系统内核瞬间执行了克隆术：

```
                    【父进程 PID: 29146】
                    代码段、数据段、堆、栈
                             │
                             ▼ 执行 fork()
       ┌─────────────────────┴─────────────────────┐
       │                                           │
【父进程继续执行】                           【全新的子进程 PID: 29147】
从 fork() 获得返回值:                       从 fork() 获得返回值:
rc = 29147 (子进程的 PID)                   rc = 0 (表示自己是子进程)
       │                                           │
       ▼                                           ▼
进入 else { parent 分支 }                   进入 else if(rc == 0) { child 分支 }
```

1. **近乎完全一致的副本**：
   - 内核在物理内存中为子进程分配了全新的地址空间，并把父进程的代码段、数据段、堆（Heap）和调用栈（Stack）**完整拷贝**了一份给子进程；
   - 子进程拥有自己的独立寄存器状态。**尤其是程序计数器（PC）**，它指向的正是 `fork()` 返回的那一瞬间！因此，子进程**绝对不会从 `main()` 的开头重新执行**，而是与父进程一道，从 `fork()` 调用的返回点同时向后执行。
2. **唯一的不同：神奇的返回值 `rc`**：
   - **对于子进程**：`fork()` 返回 `0`；
   - **对于父进程**：`fork()` 返回新创建的**子进程的 PID**（例如 `29147`）。
3. **为什么返回值设计成这样？**
   - 子进程如果想知道自己的 PID，随时可以调用 `getpid()`；但它没有必要知道谁生了它（或者可以用 `getppid()`）；
   - 父进程可能并发创建了 10 个子进程，父进程没有任何其他简单函数能查到“我刚才生下的那个孩子 PID 是多少”，因此必须由 `fork()` 直接返回给父进程。

---

### 3. 非确定性（Non-deterministic）输出之谜

在多核多任务系统中，`p1.c` 的父进程打印和子进程打印，**谁先谁后是不确定的**！
- 如果父进程在 `fork()` 返回后时间片还没用完，它会先打印 `I am parent`；
- 如果时钟中断恰好在此刻触发，CPU 调度器可能决定优先运行刚加入就绪队列的子进程，屏幕上就会先打印 `I am child`。
- **牢记**：不要对多进程执行的先后顺序做任何侥幸假设！

---

## 三、`wait()` / `waitpid()` 系统调用：驯服不确定性

为了让父进程等待子进程执行完毕，Unix 提供了 `wait()` 系统调用。看 `p2.c`：

```c
// p2.c
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main(int argc, char *argv[]) {
    printf("hello world (pid:%d)\n", (int) getpid());
    int rc = fork();
    if (rc < 0) {
        fprintf(stderr, "fork failed\n");
        exit(1);
    } else if (rc == 0) {
        printf("hello, I am child (pid:%d)\n", (int) getpid());
    } else {
        int status;
        int wc = wait(&status); // 父进程在此挂起等待！
        printf("hello, I am parent of %d (wc:%d) (status:%d) (pid:%d)\n",
               rc, wc, WEXITSTATUS(status), (int) getpid());
    }
    return 0;
}
```

运行输出永远是**确定**的：
```text
hello world (pid:29215)
hello, I am child (pid:29216)
hello, I am parent of 29216 (wc:29216) (status:0) (pid:29215)
```

### 深入细节剖析：
1. **阻塞（Blocking）机理**：
   - 父进程执行到 `wait()` 时，内核检查当前进程是否有运行中的子进程；
   - 如果有，内核将父进程的状态设置为 `SLEEPING` / `BLOCKED`，剥夺 CPU 执行权，移入等待队列；
   - 子进程运行完毕调用 `exit(status)` 时，内核唤醒父进程，将其重新置为 `READY`。
2. **退出状态码宏展开**：
   - `status` 整型变量中存储的不单单是一个数字。高 8 位存放子进程的 `exit()` 参数，低 8 位存放导致子进程被终止的信号（Signal）编号；
   - POSIX 宏 `WIFEXITED(status)` 判断是否正常退出，`WEXITSTATUS(status)` 提取退出值。

---

## 四、`exec()` 系列系统调用：偷梁换柱与永不返回的宿命

`fork()` 只是克隆了自己。但如果我们想运行一个**完全不同的程序**（比如执行 `/bin/ls`），该怎么做？
答案是 `exec()` 系统调用家族。看 `p3.c`：

```c
// p3.c
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <string.h>
#include <sys/wait.h>

int main(int argc, char *argv[]) {
    printf("hello world (pid:%d)\n", (int) getpid());
    int rc = fork();
    if (rc < 0) {
        fprintf(stderr, "fork failed\n");
        exit(1);
    } else if (rc == 0) {
        printf("hello, I am child (pid:%d)\n", (int) getpid());
        
        // 构造参数数组，注意必须以 NULL 结尾！
        char *myargs[3];
        myargs[0] = strdup("wc");      // 调用的程序名
        myargs[1] = strdup("p3.c");    // 参数：文件路径
        myargs[2] = NULL;              // 哨兵结尾标记
        
        execvp(myargs[0], myargs);     // 移形换位！
        
        // 致命考点：下面这行代码永远不会执行！
        printf("this shouldn't print out!\n");
    } else {
        int wc = wait(NULL);
        printf("hello, I am parent of %d (wc:%d) (pid:%d)\n",
               rc, wc, (int) getpid());
    }
    return 0;
}
```

运行输出：
```text
hello world (pid:29383)
hello, I am child (pid:29384)
      29     107    1030 p3.c
hello, I am parent of 29384 (wc:29384) (pid:29383)
```

### 1. `exec()` 到底干了什么？
当子进程调用 `execvp()` 时：
- **没有创建任何新进程！PID 依旧是 29384！**
- 内核在原地将当前子进程的**代码段、数据段、堆、调用栈完全清空并销毁**；
- 从磁盘中读取 `/bin/wc` 的代码和静态数据，加载进原本属于子进程的地址空间中；
- 重新初始化栈帧，把 `myargs` 传入新程序的 `main(argc, argv)`；
- **PC 计数器重置为新程序的入口地址**。

### 2. 为什么 `printf("this shouldn't print out!")` 绝不会被执行？
因为一旦 `exec` 执行成功，原程序的指令连同这行 `printf` 的机器码，**早已经在物理内存中被彻底抹除替换成 `wc` 的指令了**！它根本没有机会存在，更不可能被执行。  
只有当 `execvp` 发生错误（例如找不到可执行文件、权限不足）返回 `-1` 时，下面的代码才会被触发。

---

## 五、世纪之问：Unix 为什么非要将创建进程拆成 `fork()` 与 `exec()`？

现在我们可以回答开篇提出的终极疑问了：
**为什么不直接搞一个 `CreateProcess("wc", "p3.c")`？拆成两步究竟有什么天大的好处？**

> **答案的精髓**：  
> **正是因为在 `fork()` 之后、`exec()` 之前，存在一段短暂的“空白操作窗口（The Window of Opportunity）”！**

在这段微小的执行缝隙里：
- **子进程已经是一个完全独立于父进程的新环境**，它对自身环境的任何修改，绝不会污染和影响父进程；
- **子进程还没有加载新程序**，此时它保留着全部的系统编程权力，可以从容不迫地配置自己的运行现场：
  - 改变标准输入、标准输出、标准错误的文件指向（重定向）；
  - 建立与其它进程通信的管道（Pipes）；
  - 降权为无特权用户（安全沙箱隔离）；
  - 改变当前工作目录、调整环境变量。

**没有这个拆解，Unix Shell 强大的管道与重定向哲学将不复存在！**

### 追问到底：`fork()` 先把全部内存拷一遍，下一行又 `exec()` 抹掉，岂不是巨慢无比？
这是每个认真读到这里的人都会产生的直觉质疑。如果父进程（比如一个数据库或 Shell）占用了 4GB 内存，为了跑一个几 KB 的 `ls` 而先实打实拷贝 4GB 物理内存，系统早就卡死了。

现代 Unix/Linux 内核之所以能把 `fork()` 做到微秒级，靠的是 **写时复制（Copy-On-Write, COW）**：
1. 调用 `fork()` 时，内核**一个字节的用户物理内存都不会真正复制**！它只复制父进程的页表（Page Table），让父子进程的虚拟页指向**同一批物理页框**；
2. 同时，内核把这些共享物理页在页表里统一标记为**只读（Read-Only）**，并把物理页的引用计数加 1；
3. 如果子进程紧接着就调用 `exec()`，它几乎不改写父进程的数据，直接抛弃旧页表换上新程序——**从头到尾零拷贝！**
4. 只有当父或子真正尝试写入某一个共享页面时，CPU 触发写保护缺页异常（Page Fault），内核才在那一刻单独分配一个新 4KB 物理页框并拷贝这一页的数据。

> *(历史补充：即便有 COW，对于超大进程，光复制庞大的多级页表本身也有微毫秒级开销，因此早年还诞生过借用父进程地址空间的 `vfork()`，以及现代一步到位的库函数 `posix_spawn()`。)*

---

## 六、终极实践：Shell 是如何实现重定向（Redirection）的？

我们在终端中最常用的重定向命令：
```bash
$ wc p4.c > newfile.txt
```
Shell 在底层究竟是如何做到的？来看神作示例 `p4.c`：

```c
// p4.c: 实现标准输出重定向
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <string.h>
#include <fcntl.h>
#include <sys/wait.h>

int main(int argc, char *argv[]) {
    int rc = fork();
    if (rc < 0) {
        exit(1);
    } else if (rc == 0) {
        // ---- 奇迹发生的空白窗口 ----
        
        // 1. 关闭标准输出 (文件描述符 1)
        close(STDOUT_FILENO); 
        
        // 2. 打开目标输出文件
        // 核心铁律：Unix 总是分配当前可用的【最小数字的文件描述符】！
        // 刚才 1 被关闭了，所以 open 必然拿到 1 号描述符！
        open("./newfile.txt", O_CREAT|O_WRONLY|O_TRUNC, S_IRWXU);

        // 3. 构造参数并移形换位
        char *myargs[3];
        myargs[0] = strdup("wc");
        myargs[1] = strdup("p4.c");
        myargs[2] = NULL;
        execvp(myargs[0], myargs); // 运行 wc
    } else {
        wait(NULL);
    }
    return 0;
}
```

运行后，屏幕上**什么输出都没有**！
但查看当前目录，会赫然发现新生成了 `newfile.txt`，内容正是统计结果：
```text
$ cat newfile.txt
      32     109    1046 p4.c
```

### 深度解密：为什么重定向与管道能够无缝串联任意程序？
只看“关闭 1 号再 `open`”还不够，真正支撑 Unix 管道（如 `cat a.txt | grep foo | wc -l`）和重定向的是内核的三层打开文件结构：

```
进程 A 的 fd 表               内核全局打开文件表 (struct file)            磁盘文件对象 (inode)
┌──────────────┐             ┌─────────────────────────────────┐       ┌──────────────────┐
│ fd 0: stdin  │             │                                 │       │                  │
│ fd 1: ───────┼────────────►│ struct file (offset=1024, ref=2)├──────►│ newfile.txt      │
│ fd 2: stderr │             │                                 │       │                  │
└──────────────┘             └─────────────────────────────────┘       └──────────────────┘
                                            ▲
进程 B (fork出的子进程)                     │ (共享同一个 struct file 与 offset！)
┌──────────────┐                            │
│ fd 1: ───────┼────────────────────────────┘
└──────────────┘
```

1. **为什么 `exec` 之后重定向依然有效？** 因为 `exec` 只替换进程的**虚拟地址空间**（代码/数据/堆/栈），**不会动内核里的文件描述符表 `ofile[]`**。`wc` 程序天真地往 1 号描述符输出，数据就自动写进了 `newfile.txt`。
2. **为什么父子进程写同一个重定向文件不会互相覆盖？** 因为 `fork()` 复制 `fd` 表时，父子进程指向的是内核里**同一个 `struct file` 实例**（引用计数 `ref` 加 1），它们共享同一个当前读写偏移量 `offset`！父进程写完 100 字节把 `offset` 推到 100，子进程接着从 100 往后写。
3. **管道（`pipe()`）的经典坑点为什么会发生？** 当 Shell 用 `pipe(p)` 串联 `cat | grep` 时，`grep` 进程会循环 `read(p[0], ...)` 直到读到 `EOF（返回 0）`。而内核只有在**指向管道写端 `p[1]` 的引用计数降为 0** 时才会发送 `EOF`！如果在 `fork` 之后父进程或 `grep` 自己忘记 `close(p[1])`，`grep` 就会永远以为“还有写者没写完”，从而死等挂起。
4. *(工程提示：现代代码中重定向一般直接用原子操作 `dup2(newfd, STDOUT_FILENO)`，避免多线程环境下 `close` 和 `open` 之间插进其他线程抢走最小 fd 号。)*

**模块之间完全解耦，`wc`、`grep` 不需要为了管道和重定向写任何特殊代码，这就是 Unix 哲学最璀璨的高光时刻。**

---

## 七、其他重要进程 API：信号（Signals）

除了进程创建，操作系统还提供了在外部控制进程的 API：

- **`kill(pid, sig)` 系统调用**：
  - 它的名字叫 `kill`，但它的真实功能是：**向目标进程发送一个信号（Signal）**；
  - 常见信号：
    - `SIGINT` (Ctrl+C)：中断信号；
    - `SIGTSTP` (Ctrl+Z)：挂起暂停信号；
    - `SIGKILL` (`kill -9`)：无条件强制就地杀死进程；
    - `SIGSTOP`：强制暂停进程执行。
- **进程对信号的响应方式**：
  - **默认行为**（通常是终止或转储核心）；
  - **忽略信号**（忽略 `SIGINT` 等）；
  - **自定义捕获处理**：通过 `signal()` 或 `sigaction()` 注册信号处理函数（Signal Handler）。
- **硬核考点**：
  - **哪些信号绝对不能被捕获或忽略？**
  - **`SIGKILL` 与 `SIGSTOP`**！（注：`SIGKILL` 在 POSIX 平台通常为 9；`SIGSTOP` 编号随架构不同，x86/ARM Linux 上为 19，macOS 上为 17。）操作系统必须留给系统管理员两把终极尚方宝剑，无论用户程序如何顽抗，这两个信号由内核直接接管执行，绝无可能被用户屏蔽。

---

## 八、本章核心思维导图与结语

```
                           Unix 进程 API 三剑客
                                    │
       ┌────────────────────────────┼────────────────────────────┐
       ▼                            ▼                            ▼
    fork()                       wait()                       exec()
调用一次，返回两次            父进程阻塞等待子进程           清空旧地址空间，原壳
父子分别返回 PID 与 0         回收僵尸进程与获取退出码       换灵魂运行新程序，永不返回
       │                                                         │
       └────────────────────────────┬────────────────────────────┘
                                    ▼
                         【核心红利：空白窗口】
               在此窗口内重定向 fd、配置管道、安全隔离，
               使得 Shell 与各轻量命令实现完美解耦组合！
```

学完第 5 章，你终于理解了为什么一个看似别扭的 `fork()` + `exec()` 能够统治服务器与终端五十年。
有了这套 API 作为支撑，下一讲我们便能无缝进入 **第 6 章：受限直接执行（LDE）与 CPU 虚拟化运行机制**！
