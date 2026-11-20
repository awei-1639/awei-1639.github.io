// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://os-learn.dev',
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
