import { useMemo, useSyncExternalStore } from 'react'
import { mapAgentStatusStateToVisualStatus } from '@/lib/agent-status/aggregation/worktree-agent-status'
import {
  readBotItemsNeedingOwner,
  readBotPairedServerAsk,
  readBots,
  subscribeToBotChanges
} from '@/lib/bot-catalog-snapshot'
import { spaceKeyOfBot } from '@/lib/spaces/bot-space-key'
import { useBotLists } from '@/lib/spaces/space-bots'
import { botSpaceKey, spaceIdOfKey, type SpaceLayout } from '@/lib/spaces/space-layout'
import { spaceIdOfWorkspace } from '@/lib/spaces/space-scope'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'

const readAskingBots = (): string =>
  readBots()
    .filter((bot) => (readBotItemsNeedingOwner(bot) ?? 0) > 0 || readBotPairedServerAsk(bot))
    .map(botSpaceKey)
    .join('\n')

export function useWaitingSpaces(layout: SpaceLayout): ReadonlySet<string> {
  const botLists = useBotLists()
  const asking = useSyncExternalStore(subscribeToBotChanges, readAskingBots)
  const ids = useAppStoreFields(
    [
      'agentStatusByPaneKey',
      'repos',
      'projects',
      'projectGroups',
      'settings',
      'worktreesByRepo',
      'folderWorkspaces',
      'detectedWorktreesByRepo',
      'floatingWorkspacePath',
      'activeWorktreeId',
      'activeWorkspaceExecutionHostId'
    ],
    (state) => {
      const waiting = new Set<string>()
      for (const entry of state.agentStatusByPaneKey.values()) {
        if (!entry.worktreeId || mapAgentStatusStateToVisualStatus(entry.state) !== 'permission') {
          continue
        }
        const workspace = selectKnownWorktreeById(state, entry.worktreeId)
        const spaceId =
          workspace && !workspace.isArchived
            ? spaceIdOfWorkspace(state, workspace, layout, botLists)
            : null
        if (spaceId) {
          waiting.add(spaceId)
        }
      }
      if (asking) {
        const keys = new Set(asking.split('\n'))
        for (const bot of botLists.bots) {
          if (keys.has(botSpaceKey(bot))) {
            waiting.add(spaceIdOfKey(layout, spaceKeyOfBot(state, bot)))
          }
        }
      }
      // A string keeps the result stable while the same Spaces wait.
      return [...waiting].sort().join('\n')
    }
  )
  return useMemo(() => new Set(ids ? ids.split('\n') : []), [ids])
}
