// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://awei-1639.github.io',
  integrations: [sitemap()],
  markdown: {
    shikiConfig: {
      theme: 'github-dark',
    },
  },
  content: {
    collections: {
      books: {
        directory: 'src/content/books',
      },
      courses: {
        directory: 'src/content/courses',
      },
      projects: {
        directory: 'src/content/projects',
      },
      reviews: {
        directory: 'src/content/reviews',
      },
    },
  },
});
