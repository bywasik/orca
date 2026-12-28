import { canChangeSpace } from './space-switching'

let open: (() => void) | null = null

/** The Space row on screen offers its list, so a shortcut can open it. */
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
