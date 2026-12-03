import type { PostSummary } from './posts';

const guidePath = '/books/ostep-guide';
const cpuAliasPath = '/books/ostep-cpu-virtualization';
const directExecutionPath = '/books/ostep-ch06-direct-execution';

const chapterGroups = [
  { id: 'intro', title: '导读与入门', lastChapter: 3 },
  { id: 'cpu', title: 'CPU 虚拟化', lastChapter: 11 },
  { id: 'memory', title: '内存虚拟化', lastChapter: 24 },
  { id: 'concurrency', title: '并发与线程', lastChapter: 34 },
] as const;

const bookSections = [
  ...chapterGroups,
  { id: 'ostep', title: 'OSTEP 其他笔记' },
  { id: 'books', title: '其他教材' },
] as const;

const getChapter = (path: string) =>
  Number(path.match(/^\/books\/ostep-ch(\d+)(?:-|\/|$)/)?.[1]) || undefined;

const getChapterGroup = (chapter: number) =>
  chapterGroups.find(({ lastChapter }) => chapter <= lastChapter)?.id ?? 'ostep';

export function getOstepChapterGroup(path: string) {
  const chapter = getChapter(path);
  return chapter === undefined ? undefined : getChapterGroup(chapter);
}

export function buildBookCatalog(posts: PostSummary[]) {
  const books = posts.filter(({ section }) => section === 'books').map((post) => {
    const path = post.url.replace(/\/$/, '');
    const chapter = getChapter(path);
    const isGuide = path === guidePath;
    const prefix = post.title.match(/^OSTEP\s+(第\s*\d+(?:\s*[-–]\s*\d+)?\s*章)\s*精读\s*[：:]\s*/u);
    const group = chapter !== undefined
      ? getChapterGroup(chapter)
      : path === cpuAliasPath || post.tags.includes('CPU虚拟化')
        ? 'cpu'
        : isGuide || post.tags.includes('OSTEP') ? 'intro' : 'books';

    return {
      post,
      path,
      chapter,
      isGuide,
      group,
      label: prefix?.[1].replace('-', '–') ?? (chapter ? `第 ${chapter} 章` : '专题'),
      title: prefix ? post.title.slice(prefix[0].length) : post.title,
    };
  });

  const order = (entry: typeof books[number]) =>
    entry.isGuide ? 0 : entry.chapter ?? Number.MAX_SAFE_INTEGER;
  books.sort((a, b) => order(a) - order(b));

  return {
    sections: bookSections.map(({ id, title }) => ({
      id,
      title,
      entries: books.filter(({ group }) => group === id),
    })).filter(({ entries }) => entries.length > 0),
    ostepSeries: books.filter(({ isGuide, chapter }) => isGuide || chapter !== undefined)
      .map(({ path, isGuide, title, label }) => ({
        path,
        title,
        badge: isGuide ? '教材总览' : label,
        aliases: path === directExecutionPath ? [cpuAliasPath] : undefined,
      })),
  };
}
