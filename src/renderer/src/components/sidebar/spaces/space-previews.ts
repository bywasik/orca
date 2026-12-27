import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import type { Space } from './space-layout'
import { peekAtSpace, readSpaces } from './space-storage'
import {
  captureSpaceView,
  readSpaceView,
  restoreSpaceScroll,
  settleSpaceScroll
} from './space-view-snapshots'

/** The list renders the Space and goes back within one task, so nothing reaches the screen. */
export function drawSpacePreview(space: Space, viewport: Element): void {
  const { active } = readSpaces()
  // Rendering other rows would drop a name being typed in these.
  const isTyping = viewport.querySelector('input:focus, textarea:focus') !== null
  if (space.id === active.id || isTyping || hasVisibleOverlay()) {
    return
  }
  const scrollTops = readSpaceView(space.id)?.scrollTops
  peekAtSpace(space.id, () => {
    settleSpaceScroll(space.id, viewport)
    captureSpaceView(space.id, viewport, scrollTops)
  })
  restoreSpaceScroll(active.id, viewport)
}
