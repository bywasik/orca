import { useSyncExternalStore } from 'react'
import { createListenerSet } from '#shared/collections/listener-set'

let open: (() => void) | null = null
let wanted = false

export function offerSpaceFinder(show: () => void): () => void {
  open = show
  if (wanted) {
    wanted = false
    show()
  }
  return () => {
    if (open === show) {
      open = null
    }
  }
}

/** A sidebar just told to show offers its list a moment later. */
export function openSpaceFinder(): void {
  wanted = open === null
  open?.()
}

let crowded = false
const { subscribe, notify } = createListenerSet()

export function setSpaceRowCrowded(next: boolean): void {
  if (crowded !== next) {
    crowded = next
    notify()
  }
}

export const useSpaceRowCrowded = (): boolean => useSyncExternalStore(subscribe, () => crowded)
