import { useSyncExternalStore } from 'react'
import { createListenerSet } from '#shared/collections/listener-set'
import type { Space } from './space-layout'

/** `keys` move into the new Space, which then opens unless they came from the menu of `name`. */
export type SpaceDialogAction =
  | { kind: 'new'; keys: readonly string[]; name?: string }
  | { kind: 'edit'; space: Space }

let action: SpaceDialogAction | null = null
const { subscribe, notify } = createListenerSet()
const read = (): SpaceDialogAction | null => action

export function openSpaceDialog(next: SpaceDialogAction | null): void {
  action = next
  notify()
}

export const useSpaceDialog = (): SpaceDialogAction | null => useSyncExternalStore(subscribe, read)
