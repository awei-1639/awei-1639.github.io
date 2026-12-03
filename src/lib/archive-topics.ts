import type { PostSummary } from './posts';
import { getOstepChapterGroup } from './ostep';

interface ArchiveTopic {
  id: string;
  label: string;
  chapterGroup?: string;
  keywords: RegExp;
}

export const archiveTopics: readonly ArchiveTopic[] = [
  { id: 'process-scheduling', label: '进程与调度', chapterGroup: 'cpu', keywords: /进程|调度|cpu\s*虚拟化|process|schedul/i },
  { id: 'virtual-memory', label: '虚拟内存', chapterGroup: 'memory', keywords: /虚拟内存|内存虚拟化|地址转换|页表|分页|换页|tlb|paging|virtual memory/i },
  { id: 'concurrency', label: '并发与线程', chapterGroup: 'concurrency', keywords: /并发|线程|互斥|死锁|concurren|pthread|thread/i },
  { id: 'xv6-labs', label: 'xv6 实验', keywords: /xv6|6\.s081|6\.1810/i },
];

export function getPostTopics(post: PostSummary) {
  const chapterGroup = getOstepChapterGroup(post.url);
  const chapterTopic = archiveTopics.find((topic) => topic.chapterGroup && topic.chapterGroup === chapterGroup);
  if (chapterTopic) return [chapterTopic.id];

  const terms = [post.title, ...post.tags].join(' ').normalize('NFKC');
  return archiveTopics.filter(({ keywords }) => keywords.test(terms)).map(({ id }) => id);
}
