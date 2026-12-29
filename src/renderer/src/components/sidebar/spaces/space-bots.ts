import { useCallback, useMemo, useSyncExternalStore } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import {
  createBotOwnerMatcher,
  isTopLevelBotWorkspace,
  type BotOwnerMatchTarget
} from '#shared/bots/workspaces/bot-homes'
import { getFolderWorkspaceExecutionHostIdForRows } from '#shared/sidebar-list/hosts/host-filtering'
import { physicalWorkspaceOf } from '#shared/workspace/identity/person-workspace-key'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import type { Worktree } from '#shared/worktree/types'
import { readBots, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { readBotGroups, subscribeToBotGroupChanges } from '@/lib/bot-group-catalog-snapshot'
import { findBotByWorkspace } from '@/lib/bots/workspaces/bot-workspace'
import { findIndexedRepoOwnerForHost } from '@/lib/workspace/ownership/repo-owner-index'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { sharedBotHostOf } from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { getIndexedRepoMap } from '@/store/repos/repository-catalog-index'
import type { AppState } from '@/store/types'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { botSpaceKey, hasSpaces, projectSpaceKey, spaceIdOfKey } from './space-layout'
import { useSpaces } from './space-storage'

/** A bot, or a group chat, which has no project. */
export type SpaceBot = { hostId: ExecutionHostId; id: string; projectId?: string | null }
export type SpaceBotCatalog = Pick<AppState, 'repos' | 'projects'>

/** What decides a bot's Space: its project, or the bot itself when it has none here. */
export function spaceKeyOfBot({ repos, projects }: SpaceBotCatalog, bot: SpaceBot): string {
  const project = bot.projectId && projects.find(({ id }) => id === bot.projectId?.trim())
  const repoIds = project
    ? [...project.sourceRepoIds, ...(project.members ?? []).flatMap(({ repoId }) => repoId ?? [])]
    : []
  // The project's copy on the bot's own computer is the one it works in.
  const repo =
    repoIds.map((id) => findIndexedRepoOwnerForHost(repos, id, bot.hostId)).find(Boolean) ??
    repoIds.map((id) => getIndexedRepoMap(repos).get(id)).find(Boolean)
  return repo ? projectSpaceKey(repo) : botSpaceKey(bot)
}

export type BotLists = {
  bots: ReturnType<typeof readBots>
  groups: ReturnType<typeof readBotGroups>
}

const readBotLists = (): BotLists => ({ bots: readBots(), groups: readBotGroups() })

export function useBotLists(): BotLists {
  const bots = useSyncExternalStore(subscribeToBotChanges, readBots)
  const groups = useSyncExternalStore(subscribeToBotGroupChanges, readBotGroups)
  return useMemo(() => ({ bots, groups }), [bots, groups])
}

type BotOwner = BotOwnerMatchTarget & SpaceBot

const ownerMatchers = new WeakMap<object, ReturnType<typeof createBotOwnerMatcher<BotOwner>>>()

function matchOwner(
  bots: BotLists['bots'],
  workspace: Pick<Worktree, 'hostId' | 'botOwner'>
): SpaceBot | undefined {
  let match = ownerMatchers.get(bots)
  if (!match) {
    match = createBotOwnerMatcher<BotOwner>(
      bots.map(({ id, hostId, projectId }) => ({ id, botId: id, hostId, projectId }))
    )
    ownerMatchers.set(bots, match)
  }
  return match(workspace)
}

/** The bot or group whose home this is, or the bot that made it; `missing` when it is not loaded. */
export function spaceBotOfWorkspace(
  workspace: Pick<Worktree, 'id' | 'hostId' | 'botOwner'>,
  { bots, groups }: BotLists = readBotLists()
): SpaceBot | 'missing' | null {
  const { id, hostId, botOwner } = workspace
  const bot = findBotByWorkspace(bots, id, hostId)
  if (bot) {
    return bot
  }
  const home = physicalWorkspaceOf(id)
  const group = groups.find(
    (entry) =>
      folderWorkspaceKey(entry.folderWorkspaceId) === home &&
      (hostId === undefined || entry.hostId === hostId)
  )
  if (group) {
    return { hostId: group.hostId, id: group.id }
  }
  // Those two list under their project, like any other workspace.
  if (!botOwner || botOwner.released || isTopLevelBotWorkspace(workspace)) {
    return null
  }
  return matchOwner(bots, workspace) ?? 'missing'
}

/** Tells which bots and groups the active Space lists; null while every one is listed. */
export function useSpaceBotFilter(enabled: boolean): ((bot: SpaceBot) => boolean) | null {
  const { layout, active } = useSpaces()
  const on = enabled && hasSpaces(layout) && isMainWindow()
  const repos = useAppStoreKey('repos', (value) => (on ? value : null))
  const projects = useAppStoreKey('projects', (value) => (on ? value : null))
  const isListed = useCallback(
    (bot: SpaceBot) =>
      !repos ||
      !projects ||
      spaceIdOfKey(layout, spaceKeyOfBot({ repos, projects }, bot)) === active.id,
    [repos, projects, layout, active.id]
  )
  return on ? isListed : null
}

const projectKeys = new Map<string, string>()

/** Each bot whose project was just unset or removed, with the key that placed it until now. */
export function takeBotsWithoutProject(state: AppState): { key: string; projectKey: string }[] {
  return readBots().flatMap((bot) => {
    const key = botSpaceKey(bot)
    const placedBy = spaceKeyOfBot(state, bot)
    const projectKey = projectKeys.get(key)
    if (placedBy !== key) {
      projectKeys.set(key, placedBy)
      return []
    }
    projectKeys.delete(key)
    return projectKey ? [{ key, projectKey }] : []
  })
}

const settled = new Set<string>()

/** Reports each new bot or group once; only a home dates a group, so one without waits. */
export function takeNewBotKeys(state: AppState, since: number): string[] {
  const keys: string[] = []
  const settle = (bot: SpaceBot, addedAt: number): void => {
    const key = botSpaceKey(bot)
    settled.add(key)
    if (addedAt >= since && spaceKeyOfBot(state, bot) === key) {
      keys.push(key)
    }
  }
  for (const bot of readBots()) {
    if (!settled.has(botSpaceKey(bot))) {
      settle(bot, sharedBotHostOf(bot.hostId)?.placedAt ?? bot.createdAt)
    }
  }
  for (const group of readBotGroups()) {
    if (settled.has(botSpaceKey(group))) {
      continue
    }
    const home = selectFolderWorkspaces(state).find(
      (folder) =>
        folder.id === group.folderWorkspaceId &&
        getFolderWorkspaceExecutionHostIdForRows({
          folderWorkspace: folder,
          projectGroup: state.projectGroups.find(({ id }) => id === folder.projectGroupId),
          defaultHostId: LOCAL_EXECUTION_HOST_ID
        }) === group.hostId
    )
    if (home) {
      settle({ hostId: group.hostId, id: group.id }, home.createdAt)
    }
  }
  return keys
}
