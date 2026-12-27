/** Marks the part of a window where a horizontal swipe changes Space instead of stepping history. */
export const SPACE_SWIPE_ATTR = 'data-orca-space-swipe'

export type SpaceSwipeUpdate =
  /** Signed finger travel in CSS px since the gesture began; positive heads for the next Space. */
  | { kind: 'move'; travel: number }
  /** The fingers lifted; `cancelled` when focus or input ownership left instead. */
  | { kind: 'end'; cancelled: boolean }
  /** A three-finger page swipe, which reports only its direction. */
  | { kind: 'step'; step: 1 | -1 }
