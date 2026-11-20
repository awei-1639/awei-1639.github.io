# OS Learn — 操作系统学习博客

一个专注于计算机操作系统（Operating Systems）深度学习的静态博客网站。

- **技术栈**：[Astro](https://astro.build/) (v5+) + 纯 CSS 简洁技术风
- **设计风格**：极简排版、高留白、专注阅读体验（类似 Overreacted / OSTEP 风格）
- **核心理念**：不背面试八股，只求真懂。**理论推演 + 亲手写内核代码 + 调试真实状态机**

---

## 目录结构

```
os-blog/
├── public/                 # 静态资源 (favicon 等)
├── src/
│   ├── layouts/
│   │   ├── Base.astro      # 全站基础布局 (导航栏、页脚)
│   │   └── Post.astro      # 文章详情页布局 (标题、发布时间、标签、正文)
│   ├── styles/
│   │   └── global.css      # 全局样式与排版变量
│   └── pages/
│       ├── index.astro     # 首页 (站点介绍 + 精选文章)
│       ├── roadmap.astro   # 操作系统学习路线图
│       ├── about.astro     # 关于本站与作者
│       ├── books/          # 书籍讲解
│       │   ├── index.astro # 书籍列表
│       │   └── ostep-guide.md # OSTEP 导读与笔记
│       ├── courses/        # 课程讲解
│       │   ├── index.astro # 课程列表
│       │   └── mit-6s081-overview.md # MIT 6.S081 概览
│       ├── projects/       # 动手项目
│       │   ├── index.astro # 项目列表
│       │   └── xv6-lab0-utilities.md # xv6 环境配置与 Lab 0 实战
│       └── reviews/        # 评测对比
│           ├── index.astro # 评测列表
│           └── os-materials-comparison.md # 主流教材与公开课横评
└── astro.config.mjs        # Astro 配置文件
```

---

## 本地开发与构建

### 1. 启动本地开发预览
```bash
npm run dev
```
启动后在浏览器打开 `http://localhost:4321` 即可实时预览，修改文件支持热重载（HMR）。

### 2. 构建静态站点
```bash
npm run build
```
输出纯静态 HTML/CSS 文件到 `dist/` 目录，构建速度只需几百毫秒。

### 3. 本地预览生产构建产物
```bash
npm run preview
```

---

## 如何撰写并发布新文章？

以在「书籍讲解」版块新增一篇《CS:APP 第一章导读》为例：

1. 在 `src/pages/books/` 目录下新建 `csapp-chapter-1.md`；
2. 头部写好 Frontmatter 元数据：
   ```markdown
   ---
   layout: '../../layouts/Post.astro'
   title: 'CS:APP 第一章：计算机系统漫游精读'
   date: '2025-11-20'
   tags: ['CS:APP', '基础', '导读']
   description: '从 hello.c 的生命周期看进程、虚拟内存与硬件总线。'
   ---

   ## 这里是你的 Markdown 正文...
   ```
3. 在 `src/pages/books/index.astro` 的文章列表中添加一个卡片链接即可。

> **提示**：Astro 原生支持所有标准 Markdown 语法、表格、引用，以及带有 Shiki 语法高亮的代码块（支持 `c`, `bash`, `rust`, `python` 等几乎所有语言）。

---

## 免费一键部署推荐

- **GitHub Pages**：将代码推送到 GitHub，使用官方 Astro GitHub Action 自动构建部署；
- **Vercel / Cloudflare Pages / Netlify**：直接关联 GitHub 仓库，选择框架预设为 **Astro**，构建命令设为 `npm run build`，输出目录设为 `dist`，几秒即可上线。
