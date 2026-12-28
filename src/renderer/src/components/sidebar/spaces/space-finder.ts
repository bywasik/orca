import { useSyncExternalStore } from 'react'
import { createListenerSet } from '#shared/collections/listener-set'
import { canChangeSpace } from './space-switching'

let open: (() => void) | null = null

/** The list on screen offers itself, so a shortcut can open it. */
export function offerSpaceFinder(show: () => void): () => void {
  open = show
  return () => {
    if (open === show) {
      open = null
    }
  }
}

export const canFindSpace = (): boolean => open !== null && canChangeSpace()

export const openSpaceFinder = (): void => open?.()

let crowded = false
const { subscribe, notify } = createListenerSet()

export function setSpaceRowCrowded(next: boolean): void {
  if (crowded !== next) {
    crowded = next
    notify()
  }
}

/** Whether the row of icons is too long to show every Space at once. */
export const useSpaceRowCrowded = (): boolean => useSyncExternalStore(subscribe, () => crowded)
