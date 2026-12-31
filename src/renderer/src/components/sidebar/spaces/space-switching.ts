import { getProjectGroupHeaderKey } from '#shared/sidebar-list/sections/group-keys'
import {
  normalizeExecutionHostId,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import { isPaneSleepRecord } from '#shared/agent-session/lifecycle/agent-session-resume'
import type { Repo } from '#shared/repository/repo-types'
import { isWorktreeRetiredByRemoval } from '#shared/worktree/removal/removal-visibility'
import {
  returnToTerminalView,
  showWorkspaceListThen
} from '@/components/app-rail/app-rail-navigation'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { isModalBackdropShown } from '@/lib/overlay-interaction/visible-overlay'
import { isAutomaticWorkspaceOpen } from '@/lib/workspace/activation/automatic-workspace-open'
import {
  isMainWindow,
  isWorkspaceOwnedByThisWindow
} from '@/lib/workspace/ownership/window-ownership-client'
import { scopeProjectFilter } from '@/lib/workspace/sidebar-visibility/project-filter-reveal'
import { selectIsSleepingWorktree } from '@/lib/workspace/sleep/use-worktree-sleep-state'
import { hasWorktreeSleepIntent } from '@/lib/workspace/sleep/worktree-sleep-intent'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { sleepingAgentRecordIndex } from '@/store/terminals/sleep/sleeping-agent-record-index'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { getPublishedVisibleWorktreeShortcutTargets } from '../worktree-list/listing/visible-worktrees'
import { openSpaceFinder } from './space-finder'
import { takeBotsWithoutProject } from '@/lib/spaces/space-bots'
import {
  followProjectHosts,
  hasSpaces,
  moveKeysToSpace,
  neighborSpace,
  projectSpaceKey,
  spaceIdOfKey
} from '@/lib/spaces/space-layout'
import {
  filterIdsInSpaceOf,
  spaceIdOfListedGroup,
  spaceIdOfWorkspace,
  withSpaceScopedCatalog
} from '@/lib/spaces/space-scope'
import { readSpaces, saveSpaces, setActiveSpaceId } from '@/lib/spaces/space-storage'

const LAST_PLACES_KEY = 'orca.sidebarSpaces.lastPlaces.v1'

/** Pages beside the sidebar that a change of Space closes; behind them it would go unseen. */
const PAGES_LEFT = ['tasks', 'automations', 'artifacts']
const railStore = () => ({ getState: useAppStore.getState, setState: useAppStore.setState })

type Place = { worktreeId: string; hostId: ExecutionHostId | null }

function readPlaces(): Record<string, Place> {
  const places: Record<string, Place> = {}
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(LAST_PLACES_KEY) ?? '{}')
    for (const [spaceId, place] of Object.entries(saved ?? {})) {
      if (typeof place?.worktreeId === 'string') {
        places[spaceId] = {
          worktreeId: place.worktreeId,
          hostId: normalizeExecutionHostId(place.hostId)
        }
      }
    }
  } catch {
    // Losing the last places only means a Space opens empty.
  }
  return places
}

function rememberPlace(spaceId: string, place: Place): void {
  try {
    localStorage.setItem(LAST_PLACES_KEY, JSON.stringify({ ...readPlaces(), [spaceId]: place }))
  } catch {
    // Losing the last places only means a Space opens empty.
  }
}

function spaceIdOfPlace(state: AppState, { worktreeId, hostId }: Place): string | null {
  const workspace = state.getKnownWorktreeById(worktreeId, hostId ?? undefined)
  return !workspace || workspace.isArchived || isWorktreeRetiredByRemoval(workspace)
    ? null
    : spaceIdOfWorkspace(state, workspace, readSpaces().layout)
}

const activePlace = (state: AppState): Place | null =>
  state.activeWorktreeId
    ? { worktreeId: state.activeWorktreeId, hostId: state.activeWorkspaceExecutionHostId }
    : null

/** Off when the user stays on a bot's home, or already has a workspace of that Space open. */
const opensLastPlace = (from: Place | null, fromSpaceId: string | null, spaceId: string): boolean =>
  !from || (fromSpaceId !== null && fromSpaceId !== spaceId)

type SpaceChange = {
  /** Opens the Space's last workspace without waking anything asleep there. */
  openPlace: () => void
  /** Lists the Space; false when something newer has replaced this change. */
  showList: () => boolean
}

let underway: { spaceId: string; onReplaced?: () => void } | null = null
let openingPlace = false

function replaceUnderway(change: typeof underway): void {
  const replaced = underway
  underway = change
  replaced?.onReplaced?.()
}

/** Changes Space in two halves, so a swipe can open the workspace while the list still slides. */
export function startSpaceChange(spaceId: string, onReplaced?: () => void): SpaceChange {
  const state = useAppStore.getState()
  const from = activePlace(state)
  const fromSpaceId = from && spaceIdOfPlace(state, from)
  if (from && fromSpaceId) {
    rememberPlace(fromSpaceId, from)
  }
  let opened = false
  const openPlace = (): void => {
    if (opened) {
      return
    }
    opened = true
    if (PAGES_LEFT.includes(useAppStore.getState().activeView)) {
      returnToTerminalView(railStore())
    }
    if (opensLastPlace(from, fromSpaceId, spaceId)) {
      openingPlace = true
      try {
        openLastPlace(spaceId)
      } finally {
        openingPlace = false
      }
    }
  }
  state.setSidebarBody('workspaces')
  state.setSidebarOpen(true)
  const change = { spaceId, onReplaced }
  replaceUnderway(change)
  return {
    openPlace: () => {
      if (underway === change) {
        openPlace()
      }
    },
    showList: () => {
      if (underway !== change) {
        return false
      }
      underway = null
      setActiveSpaceId(spaceId)
      openPlace()
      return true
    }
  }
}

/** Softens the jump to another workspace; it starts part way so the pane never blinks empty. */
function fadeInWorkspace(): void {
  if (!readPrefersReducedMotion()) {
    document
      .querySelector('[data-app-page-column]')
      ?.parentElement?.animate({ opacity: [0.35, 1] }, { duration: 120, easing: 'ease-out' })
  }
}

/** Put to sleep on purpose; one that merely stopped with the app resumes as usual. */
function wasPutToSleep(state: AppState, worktreeId: string): boolean {
  return (
    selectIsSleepingWorktree(state, worktreeId) &&
    (hasWorktreeSleepIntent(worktreeId) ||
      sleepingAgentRecordIndex
        .entries(state.sleepingAgentSessionsByPaneKey, worktreeId)
        .some(([, record]) => isPaneSleepRecord(record)))
  )
}

function lastOpenablePlace(state: AppState, spaceId: string): Place | null {
  const to = readPlaces()[spaceId]
  return to &&
    spaceIdOfPlace(state, to) === spaceId &&
    isWorkspaceOwnedByThisWindow(to.worktreeId, to.hostId) &&
    // Opening a workspace wakes its agents, and changing Space is no request for that.
    !wasPutToSleep(state, to.worktreeId)
    ? to
    : null
}

/** The workspace a change to this Space would open, so its picture can mark the row already. */
export function worktreeOpenedWith(spaceId: string): string | null {
  const state = useAppStore.getState()
  const from = activePlace(state)
  return opensLastPlace(from, from && spaceIdOfPlace(state, from), spaceId)
    ? (lastOpenablePlace(state, spaceId)?.worktreeId ?? null)
    : null
}

function openLastPlace(spaceId: string): void {
  const state = useAppStore.getState()
  const to = lastOpenablePlace(state, spaceId)
  if (to) {
    const opened = state.setActiveWorktree(to.worktreeId, to.hostId ?? undefined, {
      skipActivationSpawn: true
    })
    if (opened) {
      state.recordWorktreeVisit(to.worktreeId)
      fadeInWorkspace()
    }
    return
  }
  // With nothing open on either side the page stays as it is; a fade would only flicker.
  if (state.activeWorktreeId !== null || state.activePendingCreationId !== null) {
    state.setActiveWorktree(null)
    fadeInWorkspace()
  }
  // The setup card and new worktrees would still follow a project this Space does not list.
  if (state.activeRepoId !== null) {
    state.setActiveRepo(null)
  }
}

const headedSpaceId = (): string => underway?.spaceId ?? readSpaces().active.id

export function showSpace(spaceId: string): void {
  if (
    spaceId !== headedSpaceId() &&
    readSpaces().layout.spaces.some((space) => space.id === spaceId)
  ) {
    startSpaceChange(spaceId).showList()
  }
}

export function showNeighborSpace(step: 1 | -1): void {
  const next = neighborSpace(readSpaces().layout, headedSpaceId(), step)
  if (next) {
    showSpace(next.id)
  }
}

export function showSpaceOfHeader(rowKey: string, repo?: Repo): void {
  const { layout } = readSpaces()
  if (!canChangeSpace()) {
    return
  }
  if (repo) {
    showSpace(spaceIdOfKey(layout, projectSpaceKey(repo)))
    return
  }
  const state = useAppStore.getState()
  const { projectGroups } = state
  const group = projectGroups.find(({ id }) => getProjectGroupHeaderKey(id) === rowKey)
  // One of its projects can already list it in the Space on screen.
  if (group && !withSpaceScopedCatalog(state).projectGroups.includes(group)) {
    showSpace(spaceIdOfListedGroup(layout, projectGroups, group))
  }
}

/** Spaces are the main window's; a project window lists only its own project. */
const canChangeSpace = (): boolean => isMainWindow() && hasSpaces(readSpaces().layout)

/** Off behind a dialog or on a page that stays, where the workspace would change out of sight. */
export const canChangeSpaceByShortcut = (): boolean =>
  canChangeSpace() &&
  ['terminal', ...PAGES_LEFT].includes(useAppStore.getState().activeView) &&
  !isModalBackdropShown()

/** The list of Spaces hangs from the sidebar, so that shows first. */
export function findSpace(): void {
  if (!showWorkspaceListThen(railStore(), openSpaceFinder)) {
    useAppStore.getState().setSidebarOpen(true)
    openSpaceFinder()
  }
}

export function showSpaceAt(index: number): void {
  const space = readSpaces().layout.spaces[index]
  if (space) {
    showSpace(space.id)
  }
}

/** Losing its project changes what places a bot, not where the user looks for it. */
function keepBotsInPlace(): void {
  const kept = takeBotsWithoutProject(useAppStore.getState())
  if (kept.length > 0) {
    saveSpaces((layout) =>
      kept.reduce(
        (next, { key, projectKey }) =>
          moveKeysToSpace(next, [key], spaceIdOfKey(layout, projectKey)),
        layout
      )
    )
  }
}

/** A row on the list can belong to a parent in this Space, so opening it needs no other one. */
const isListed = ({ worktreeId, hostId }: Place): boolean =>
  getPublishedVisibleWorktreeShortcutTargets()?.some(
    (row) => row.id === worktreeId && (!row.executionHostId || row.executionHostId === hostId)
  ) ?? false

/** Moving the open project elsewhere leaves the sidebar in place, until the user asks to see it. */
export function showSpaceOfOpenPlace(): void {
  const state = useAppStore.getState()
  const place = activePlace(state)
  const spaceId = place && spaceIdOfPlace(state, place)
  if (spaceId && canChangeSpace() && !isListed(place)) {
    replaceUnderway(null)
    setActiveSpaceId(spaceId)
  }
}

/** For picks made without the user, which must not leave the Space on screen. */
export function isInShownSpace(worktreeId: string, hostId: ExecutionHostId | null): boolean {
  if (!canChangeSpace()) {
    return true
  }
  const spaceId = spaceIdOfPlace(useAppStore.getState(), { worktreeId, hostId })
  return spaceId === null || spaceId === headedSpaceId()
}

const FOLLOWED_KEYS = [
  'activeWorktreeId',
  'activeWorkspaceExecutionHostId',
  'repos',
  'projects',
  'projectGroups',
  'folderWorkspaces',
  'pendingRevealWorktree'
] as const

export function followWorkspaceSpaces(): () => void {
  let previous = useAppStore.getState()
  saveSpaces((layout) => followProjectHosts(layout, previous.repos))
  keepBotsInPlace()
  const stopBots = subscribeToBotChanges(keepBotsInPlace)
  const unscope = scopeProjectFilter(filterIdsInSpaceOf)
  const unsubscribe = subscribeAppStoreKeys(FOLLOWED_KEYS, () => {
    const state = useAppStore.getState()
    const before = previous
    previous = state
    if (state.repos !== before.repos || state.projects !== before.projects) {
      keepBotsInPlace()
    }
    const spaces = readSpaces()
    if (!hasSpaces(spaces.layout)) {
      return
    }
    if (state.repos !== before.repos) {
      saveSpaces((layout) => followProjectHosts(layout, state.repos))
    }
    const reveal = state.pendingRevealWorktree
    if (
      reveal !== before.pendingRevealWorktree &&
      reveal?.worktreeId === state.activeWorktreeId &&
      !reveal.keepFolds &&
      !isAutomaticWorkspaceOpen()
    ) {
      showSpaceOfOpenPlace()
    }
    const place = activePlace(state)
    if (
      !place ||
      (state.activeWorktreeId === before.activeWorktreeId &&
        state.activeWorkspaceExecutionHostId === before.activeWorkspaceExecutionHostId)
    ) {
      return
    }
    const spaceId = spaceIdOfPlace(state, place)
    if (spaceId) {
      rememberPlace(spaceId, place)
      if (!openingPlace && !isAutomaticWorkspaceOpen()) {
        replaceUnderway(null)
        if (!isListed(place)) {
          setActiveSpaceId(spaceId)
        }
      }
    }
  })
  return () => {
    stopBots()
    unscope()
    unsubscribe()
  }
}
