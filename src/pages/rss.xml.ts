import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { posts, postSections } from '../lib/posts';

export const GET: APIRoute = ({ site, url }) => rss({
  title: 'OS Learn',
  description: '操作系统教材、公开课与内核实验的学习笔记。',
  site: site ?? url.origin,
  items: posts.map((post) => ({
    title: post.title,
    link: post.url,
    description: post.description,
    pubDate: post.date ? new Date(post.date) : undefined,
    categories: [postSections[post.section], ...post.tags],
  })),
  customData: '<language>zh-CN</language>',
});
