import { flushSync } from 'react-dom'
import { markSidebarWorktreeActiveImmediately } from '../worktree-list/rows/option-dom'
import { supersedeVirtualizedScrollAnchorRestore } from '@/lib/list-interaction/virtualized-scrolling/requestVirtualizedScrollAnchorRecord'

const STILL = '[data-space-swipe-fixed], [data-space-swipe-preview]'
const CAPPED_SECTIONS = '[data-sidebar-bots-split], [data-sidebar-threads-split]'
const SCROLLERS = '.worktree-sidebar-scrollbar, .bot-sidebar-scrollbar'
const MAX_SNAPSHOTS = 12

type ListName = 'projects' | 'bots' | 'threads'
type ScrollTops = Readonly<Partial<Record<ListName, number>>>

export type SpaceSnapshotView = {
  nodes: readonly HTMLElement[]
  scrollTops: ScrollTops
}

const snapshots = new Map<string, SpaceSnapshotView>()
/** Outlives the pictures, which only a few Spaces keep. */
const savedScrollTops = new Map<string, ScrollTops>()

const scrollersIn = (nodes: readonly Element[]): Element[] =>
  nodes.flatMap((node) => [
    ...(node.matches(SCROLLERS) ? [node] : []),
    ...node.querySelectorAll(SCROLLERS)
  ])

/** By name, as a Space without bots or chats has fewer lists. */
const listNameOf = (scroller: Element): ListName =>
  scroller.matches('[data-worktree-sidebar]')
    ? 'projects'
    : scroller.matches('.bot-sidebar-scrollbar')
      ? 'bots'
      : 'threads'

function readScrollTops(rows: readonly Element[]): ScrollTops {
  const tops: Partial<Record<ListName, number>> = {}
  for (const scroller of scrollersIn(rows)) {
    const name = listNameOf(scroller)
    tops[name] = Math.max(tops[name] ?? 0, scroller.scrollTop)
  }
  return tops
}

const liveRows = (viewport: Element): Element[] =>
  [...viewport.children].filter((child) => !child.matches(STILL))

/** Keeps how a Space looks as it leaves, so a swipe back can show it before its rows render. */
export function captureSpaceView(
  spaceId: string,
  viewport: Element,
  { scrollTops, opens }: { scrollTops?: ScrollTops; opens?: string | null } = {}
): void {
  const rows = liveRows(viewport)
  const nodes = rows.flatMap((row) => {
    const copy = row.cloneNode(true)
    if (!(copy instanceof HTMLElement)) {
      return []
    }
    // The swipe under way has moved the rows; the copy starts in place.
    copy.style.transform = ''
    if (row.matches(CAPPED_SECTIONS)) {
      // Their cap is a share of the viewport, and the preview is shorter than that.
      copy.style.maxHeight = `${row.getBoundingClientRect().height}px`
    }
    for (const element of [copy, ...copy.querySelectorAll('[id]')]) {
      element.removeAttribute('id')
    }
    return [copy]
  })
  const list = scrollersIn(nodes).find((scroller) => listNameOf(scroller) === 'projects')
  if (opens && list) {
    markSidebarWorktreeActiveImmediately(opens, undefined, list)
  }
  const tops = { ...readScrollTops(rows), ...scrollTops }
  savedScrollTops.set(spaceId, tops)
  snapshots.delete(spaceId)
  snapshots.set(spaceId, { nodes, scrollTops: tops })
  const oldest = snapshots.keys().next().value
  if (snapshots.size > MAX_SNAPSHOTS && oldest !== undefined) {
    snapshots.delete(oldest)
  }
}

export const readSpaceView = (spaceId: string): SpaceSnapshotView | undefined =>
  snapshots.get(spaceId)

export function mountSpaceView(container: Element, view: SpaceSnapshotView): void {
  container.replaceChildren(...view.nodes)
  for (const scroller of scrollersIn(view.nodes)) {
    scroller.scrollTop = view.scrollTops[listNameOf(scroller)] ?? 0
  }
}

/** Every Space shares the live lists, which would keep the last Space's scroll. */
export function restoreSpaceScroll(spaceId: string, viewport: Element): void {
  const tops = savedScrollTops.get(spaceId)
  for (const scroller of scrollersIn(liveRows(viewport))) {
    const name = listNameOf(scroller)
    const top = tops?.[name] ?? 0
    if (name === 'projects' && scroller instanceof HTMLElement) {
      // The list would otherwise look for the row the last Space had on top.
      supersedeVirtualizedScrollAnchorRestore(scroller, top)
    }
    scroller.scrollTop = top
  }
}

/** Two passes: a list that just mounted has no height to scroll until the first one. */
export function settleSpaceScroll(spaceId: string, viewport: Element): void {
  for (let pass = 0; pass < 2; pass++) {
    restoreSpaceScroll(spaceId, viewport)
    flushSync(() => {
      for (const scroller of scrollersIn(liveRows(viewport))) {
        scroller.dispatchEvent(new Event('scroll'))
      }
    })
  }
}
