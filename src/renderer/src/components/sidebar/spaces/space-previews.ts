import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import type { Space } from '@/lib/spaces/space-layout'
import { peekAtSpace, readSpaces } from '@/lib/spaces/space-storage'
import { worktreeOpenedWith } from './space-switching'
import {
  captureSpaceView,
  readSpaceView,
  restoreSpaceScroll,
  settleSpaceScroll
} from './space-view-snapshots'

const LIST = '[data-worktree-sidebar]'

/** The list renders the Space and goes back within one task, so nothing reaches the screen. */
export function drawSpacePreview(space: Space, viewport: Element): void {
  const { active } = readSpaces()
  // Rendering other rows would drop the keyboard's place in these, or a name being typed.
  const usesKeyboard = viewport.querySelector(`:focus-visible:not(${LIST})`) !== null
  if (space.id === active.id || usesKeyboard || hasVisibleOverlay()) {
    return
  }
  const scrollTops = readSpaceView(space.id)?.scrollTops
  const opens = worktreeOpenedWith(space.id)
  const listFocused = viewport.querySelector(LIST)?.contains(document.activeElement)
  const { scrollTop } = viewport
  peekAtSpace(space.id, () => {
    settleSpaceScroll(space.id, viewport)
    captureSpaceView(space.id, viewport, { scrollTops, opens })
  })
  // The rows came back as new elements, and next to an empty Space so did the list.
  if (listFocused && document.activeElement === document.body) {
    viewport.querySelector<HTMLElement>(LIST)?.focus({ preventScroll: true })
  }
  restoreSpaceScroll(active.id, viewport)
  viewport.scrollTop = scrollTop
}
