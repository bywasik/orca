import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import type { Space } from './space-layout'
import { peekAtSpace, readSpaces } from './space-storage'
import { worktreeOpenedWith } from './space-switching'
import {
  captureSpaceView,
  readSpaceView,
  restoreSpaceScroll,
  settleSpaceScroll
} from './space-view-snapshots'

/** The list renders the Space and goes back within one task, so nothing reaches the screen. */
export function drawSpacePreview(space: Space, viewport: Element): void {
  const { active } = readSpaces()
  // Rendering other rows would drop the keyboard's place in these, or a name being typed.
  const usesKeyboard =
    viewport.querySelector(':focus-visible:not([data-worktree-sidebar])') !== null
  if (space.id === active.id || usesKeyboard || hasVisibleOverlay()) {
    return
  }
  const scrollTops = readSpaceView(space.id)?.scrollTops
  const opens = worktreeOpenedWith(space.id)
  peekAtSpace(space.id, () => {
    settleSpaceScroll(space.id, viewport)
    captureSpaceView(space.id, viewport, { scrollTops, opens })
  })
  restoreSpaceScroll(active.id, viewport)
}
