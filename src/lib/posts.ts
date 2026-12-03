import type { MarkdownInstance } from 'astro';

export const postSections = {
  books: '书籍讲解',
  courses: '课程讲解',
  projects: '动手项目',
  reviews: '评测对比',
  roadmap: '学习路线',
};

export type PostSection = keyof typeof postSections;

interface PostFrontmatter {
  title: string;
  description?: string;
  date?: string | Date;
  tags?: string[];
}

export interface PostSummary {
  url: string;
  section: PostSection;
  title: string;
  description?: string;
  date: string;
  tags: string[];
}

const pages = import.meta.glob<MarkdownInstance<PostFrontmatter>>(
  '../pages/{books,courses,projects,reviews,roadmap}/**/*.md',
  { eager: true },
);

const byUrl = new Intl.Collator('en', { numeric: true });

export const posts = Object.values(pages)
  .flatMap<PostSummary>(({ url, frontmatter }) => {
    if (!url) return [];

    const { title, description, date, tags = [] } = frontmatter;
    const section = url.split('/')[1] as PostSection;
    const normalizedDate = date ? new Date(date) : null;

    return [{
      url,
      section,
      title,
      description,
      date: normalizedDate && Number.isFinite(normalizedDate.getTime())
        ? normalizedDate.toISOString().slice(0, 10)
        : '',
      tags,
    }];
  })
  .sort((a, b) => b.date.localeCompare(a.date) || byUrl.compare(b.url, a.url));
