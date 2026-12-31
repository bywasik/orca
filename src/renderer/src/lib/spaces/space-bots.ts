import { useCallback, useMemo, useSyncExternalStore } from 'react'
import {
  createBotOwnerMatcher,
  isTopLevelBotWorkspace,
  type BotOwnerMatchTarget
} from '#shared/bots/workspaces/bot-homes'
import { physicalWorkspaceOf } from '#shared/workspace/identity/person-workspace-key'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import type { Worktree } from '#shared/worktree/types'
import { readBots, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { readBotGroups, subscribeToBotGroupChanges } from '@/lib/bot-group-catalog-snapshot'
import { findBotByWorkspace } from '@/lib/bots/workspaces/bot-workspace'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import type { AppState } from '@/store/types'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { spaceKeyOfBot, type SpaceBot } from './bot-space-key'
import { botSpaceKey, hasSpaces, spaceIdOfKey } from './space-layout'
import { useSpaces } from './space-storage'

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
