import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { createListenerSet } from '#shared/collections/listener-set'
import {
  DEFAULT_SPACE_ID,
  EMPTY_SPACE_LAYOUT,
  hasSpaces,
  readSpaceLayout,
  resolveActiveSpace,
  type Space,
  type SpaceLayout
} from './space-layout'

export const SPACE_LAYOUT_KEY = 'orca.sidebarSpaces.v1'
export const ACTIVE_SPACE_KEY = 'orca.sidebarSpaces.active.v1'

export type SpaceSnapshot = {
  layout: SpaceLayout
  active: Space
  /** Moves with either value, so caches of scoped lists can key on one number. */
  revision: number
  /** Another Space is drawn for a picture; lists must not drop state for rows it lacks. */
  peeking: boolean
}

export const isScoped = ({ layout }: SpaceSnapshot): boolean => hasSpaces(layout) && isMainWindow()

let peekedId: string | null = null

/** Browser tabs share one storage, so the saved id only says where a window starts. */
let chosenId: string | undefined

let cached: { raw: string | null; activeId: string | null; snapshot: SpaceSnapshot } | undefined

export function readSpaces(): SpaceSnapshot {
  let raw: string | null = null
  let activeId: string | null = null
  let layout = EMPTY_SPACE_LAYOUT
  try {
    raw = localStorage.getItem(SPACE_LAYOUT_KEY)
    chosenId ??= localStorage.getItem(ACTIVE_SPACE_KEY) ?? DEFAULT_SPACE_ID
    activeId = peekedId ?? chosenId
    if (cached?.raw === raw && cached.activeId === activeId) {
      return cached.snapshot
    }
    layout = cached?.raw === raw ? cached.snapshot.layout : readSpaceLayout(raw)
  } catch {
    layout = EMPTY_SPACE_LAYOUT
    if (cached?.raw === raw && cached.activeId === activeId) {
      return cached.snapshot
    }
  }
  const snapshot = {
    layout,
    active: resolveActiveSpace(layout, activeId),
    revision: (cached?.snapshot.revision ?? 0) + 1,
    peeking: peekedId !== null
  }
  cached = { raw, activeId, snapshot }
  return snapshot
}

const { subscribe, notify } = createListenerSet()
const onStorage = (event: StorageEvent): void => {
  if (!event.key || event.key === SPACE_LAYOUT_KEY) {
    notify()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', onStorage)
}

export const useSpaces = (): SpaceSnapshot => useSyncExternalStore(subscribe, readSpaces)

const reportSaveFailure = (): void => {
  toast.error(translate('sidebar.spaces.saveFailed', 'Could not save Spaces on this device.'))
}

/** Sets a damaged layout aside, or no later change could ever be saved. */
function readLayoutToEdit(): SpaceLayout {
  const raw = localStorage.getItem(SPACE_LAYOUT_KEY)
  try {
    return readSpaceLayout(raw)
  } catch {
    localStorage.setItem(`${SPACE_LAYOUT_KEY}.invalid`, raw ?? '')
    return EMPTY_SPACE_LAYOUT
  }
}

/** Synchronous read-modify-write: only the main window edits Spaces. */
export function saveSpaces(edit: (layout: SpaceLayout) => SpaceLayout): boolean {
  try {
    const before = readLayoutToEdit()
    const next = edit(before)
    if (next === before) {
      return true
    }
    localStorage.setItem(SPACE_LAYOUT_KEY, JSON.stringify(next))
    notify()
    return true
  } catch {
    reportSaveFailure()
    return false
  }
}

const beforeChange = createListenerSet()
/** Runs while the outgoing Space is still on screen. */
export const beforeSpaceChange = beforeChange.subscribe

export function peekAtSpace(id: string, look: () => void): void {
  if (peekedId !== null) {
    return
  }
  beforeChange.notify()
  try {
    peekedId = id
    flushSync(notify)
    look()
  } finally {
    peekedId = null
    flushSync(notify)
  }
}

export function setActiveSpaceId(id: string): void {
  if (chosenId === id) {
    return
  }
  beforeChange.notify()
  chosenId = id
  try {
    localStorage.setItem(ACTIVE_SPACE_KEY, id)
  } catch {
    // Losing it only means the next start opens another Space.
  }
  notify()
}
