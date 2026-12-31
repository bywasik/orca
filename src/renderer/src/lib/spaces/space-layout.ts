import { getRepoExecutionHostId, type ExecutionHostId } from '#shared/execution-host/execution-host'
import type { Repo } from '#shared/repository/repo-types'
import { isPlainRecord } from '#shared/validation/plain-record'

export const DEFAULT_SPACE_ID = 'default'
export const MAX_SPACE_NAME_LENGTH = 60

export type Space = {
  id: string
  name: string
  emoji?: string
  /** The default Space lists whatever no other claims, so it only keeps groups moved out of a parent. */
  keys: readonly string[]
}

/** The default Space is always first; a layout with only that one means Spaces are off. */
export type SpaceLayout = { spaces: readonly Space[] }

export const EMPTY_SPACE_LAYOUT: SpaceLayout = {
  spaces: [{ id: DEFAULT_SPACE_ID, name: '', keys: [] }]
}

export const hasSpaces = (layout: SpaceLayout): boolean => layout.spaces.length > 1

export type HostedRepo = Pick<Repo, 'id' | 'connectionId' | 'executionHostId'>

/** By the repo's own host, never the server picked in Settings: picking another would lose every key. */
export function projectSpaceKey(repo: HostedRepo): string {
  return `${PROJECT_KEY_PREFIX}${getRepoExecutionHostId(repo)}|${repo.id}`
}

const PROJECT_KEY_PREFIX = 'project:'
const GROUP_KEY_PREFIX = 'group:'

export const groupSpaceKey = (hostId: ExecutionHostId, projectGroupId: string): string =>
  `${GROUP_KEY_PREFIX}${hostId}|${projectGroupId}`

export const chatSpaceKey = (hostId: ExecutionHostId, folderWorkspaceId: string): string =>
  `chat:${hostId}|${folderWorkspaceId}`

/** A bot or group chat without a project, named as its sidebar row is. */
export const botSpaceKey = (bot: { hostId: ExecutionHostId; id: string }): string =>
  `bot:${bot.hostId}/${bot.id}`

/** Throws on a damaged value, so a save can set it aside instead of dropping it. */
export function readSpaceLayout(raw: string | null): SpaceLayout {
  if (raw === null) {
    return EMPTY_SPACE_LAYOUT
  }
  const value: unknown = JSON.parse(raw)
  if (!isPlainRecord(value) || !Array.isArray(value.spaces)) {
    throw new Error('Unreadable Spaces layout')
  }
  const claimed = new Set<string>()
  const ids = new Set<string>()
  const spaces = value.spaces.map((entry: unknown): Space => {
    if (!isPlainRecord(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string') {
      throw new Error('Unreadable Space')
    }
    if (ids.has(entry.id)) {
      throw new Error('Duplicate Space')
    }
    ids.add(entry.id)
    const keys = (Array.isArray(entry.keys) ? entry.keys : []).filter(
      (key): key is string => typeof key === 'string' && !claimed.has(key)
    )
    keys.forEach((key) => claimed.add(key))
    return {
      id: entry.id,
      name: entry.name,
      ...(typeof entry.emoji === 'string' && entry.emoji ? { emoji: entry.emoji } : {}),
      keys
    }
  })
  if (spaces[0]?.id !== DEFAULT_SPACE_ID) {
    throw new Error('Missing default Space')
  }
  return { spaces }
}

export const claimingSpaceId = (layout: SpaceLayout, key: string): string | undefined =>
  layout.spaces.find((space) => space.keys.includes(key))?.id

export const spaceIdOfKey = (layout: SpaceLayout, key: string): string =>
  claimingSpaceId(layout, key) ?? DEFAULT_SPACE_ID

export function resolveActiveSpace(layout: SpaceLayout, activeId: string | null): Space {
  return layout.spaces.find((space) => space.id === activeId) ?? layout.spaces[0]
}

export function moveKeysToSpace(
  layout: SpaceLayout,
  keys: readonly string[],
  spaceId: string
): SpaceLayout {
  // An unclaimed group follows its parent, so staying in the default Space must be saved for it.
  const saved =
    spaceId === DEFAULT_SPACE_ID ? keys.filter((key) => key.startsWith(GROUP_KEY_PREFIX)) : keys
  if (
    !layout.spaces.some((space) => space.id === spaceId) ||
    (keys.every((key) => spaceIdOfKey(layout, key) === spaceId) &&
      saved.every((key) => claimingSpaceId(layout, key) === spaceId))
  ) {
    return layout
  }
  const moving = new Set(keys)
  return {
    spaces: layout.spaces.map((space) => {
      const kept = space.keys.filter((key) => !moving.has(key))
      return { ...space, keys: space.id === spaceId ? [...kept, ...new Set(saved)] : kept }
    })
  }
}

/** Orca can move a project to another host and keep its id: from SSH to a server there, or into WSL. */
export function followProjectHosts(layout: SpaceLayout, repos: readonly HostedRepo[]): SpaceLayout {
  const listed = new Set(repos.map(projectSpaceKey))
  let changed = false
  const follow = (key: string): string => {
    if (!key.startsWith(PROJECT_KEY_PREFIX) || listed.has(key)) {
      return key
    }
    const id = key.slice(key.indexOf('|') + 1)
    const [moved, ...others] = repos.filter((repo) => repo.id === id).map(projectSpaceKey)
    if (!moved || others.length > 0 || claimingSpaceId(layout, moved) !== undefined) {
      return key
    }
    changed = true
    return moved
  }
  const spaces = layout.spaces.map((space) => ({ ...space, keys: space.keys.map(follow) }))
  return changed ? { spaces } : layout
}

/** Takes back one move: keys moved again since stay put, and any whose old Space is gone go first. */
export function undoMove(
  layout: SpaceLayout,
  keys: readonly string[],
  before: SpaceLayout,
  after: SpaceLayout
): SpaceLayout {
  const back = new Map<string, string | undefined>()
  for (const key of keys) {
    const now = claimingSpaceId(layout, key)
    const movedTo = claimingSpaceId(after, key)
    const targetGone = !layout.spaces.some((space) => space.id === movedTo)
    if (now === movedTo || (now === undefined && targetGone)) {
      back.set(key, claimingSpaceId(before, key))
    }
  }
  return {
    spaces: layout.spaces.map((space) => ({
      ...space,
      keys: [
        ...space.keys.filter((key) => !back.has(key)),
        ...[...back.keys()].filter((key) => back.get(key) === space.id)
      ]
    }))
  }
}

const cleanName = (name: string): string => name.trim().slice(0, MAX_SPACE_NAME_LENGTH)

export function addSpace(
  layout: SpaceLayout,
  space: { id: string; name: string; emoji?: string },
  keys: readonly string[] = []
): SpaceLayout {
  const added = {
    spaces: [
      ...layout.spaces,
      {
        id: space.id,
        name: cleanName(space.name),
        ...(space.emoji ? { emoji: space.emoji } : {}),
        keys: []
      }
    ]
  }
  return moveKeysToSpace(added, keys, space.id)
}

export function editSpace(
  layout: SpaceLayout,
  id: string,
  { name, emoji }: { name: string; emoji?: string }
): SpaceLayout {
  return {
    spaces: layout.spaces.map((space) =>
      space.id === id
        ? { id, name: cleanName(name), ...(emoji ? { emoji } : {}), keys: space.keys }
        : space
    )
  }
}

export function removeSpace(layout: SpaceLayout, id: string): SpaceLayout {
  return id === DEFAULT_SPACE_ID
    ? layout
    : { spaces: layout.spaces.filter((space) => space.id !== id) }
}

export function neighborSpace(layout: SpaceLayout, activeId: string, step: 1 | -1): Space | null {
  const index = layout.spaces.findIndex((space) => space.id === activeId)
  return index === -1 ? null : (layout.spaces[index + step] ?? null)
}
