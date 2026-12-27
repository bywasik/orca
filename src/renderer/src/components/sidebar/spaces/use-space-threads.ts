import { useMemo } from 'react'
import type { SidebarThread } from '../threads/thread-record'
import { useInActiveSpace } from './space-scope'

type ThreadLists = { threads: SidebarThread[]; doneThreads: SidebarThread[] }

/** The active Space's threads; one whose workspace no Space owns stays in all of them. */
export function useSpaceThreads({
  threads,
  doneThreads,
  closed
}: ThreadLists & { closed: ThreadLists }): ThreadLists & { closed: ThreadLists } {
  const inSpace = useInActiveSpace()
  return useMemo(() => {
    if (!inSpace) {
      return { threads, doneThreads, closed }
    }
    const listed = ({ worktree }: SidebarThread): boolean => inSpace(worktree)
    return {
      threads: threads.filter(listed),
      doneThreads: doneThreads.filter(listed),
      closed: {
        threads: closed.threads.filter(listed),
        doneThreads: closed.doneThreads.filter(listed)
      }
    }
  }, [threads, doneThreads, closed, inSpace])
}
