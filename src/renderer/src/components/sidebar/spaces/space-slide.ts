import { useSyncExternalStore } from 'react'
import { createListenerSet } from '#shared/collections/listener-set'
import { showSpace } from './space-switching'

let slide: ((spaceId: string) => boolean) | null = null

/** The sidebar on screen offers its slide; it answers false when it cannot run one. */
export function offerSpaceSlide(run: (spaceId: string) => boolean): () => void {
  slide = run
  return () => {
    if (slide === run) {
      slide = null
    }
  }
}

export function slideToSpace(spaceId: string): void {
  if (!slide?.(spaceId)) {
    showSpace(spaceId)
  }
}

let headingId: string | null = null
const { subscribe, notify } = createListenerSet()

export function setHeadingSpaceId(spaceId: string | null): void {
  if (headingId !== spaceId) {
    headingId = spaceId
    notify()
  }
}

/** The Space a slide is on its way to, so its icon answers before the list arrives. */
export const useHeadingSpaceId = (): string | null =>
  useSyncExternalStore(subscribe, () => headingId)
