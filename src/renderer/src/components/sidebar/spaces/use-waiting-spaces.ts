import { useMemo } from 'react'
import { mapAgentStatusStateToVisualStatus } from '@/lib/agent-status/aggregation/worktree-agent-status'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'
import type { SpaceLayout } from '@/lib/spaces/space-layout'
import { spaceIdOfWorkspace } from '@/lib/spaces/space-scope'

export function useWaitingSpaces(layout: SpaceLayout): ReadonlySet<string> {
  const ids = useAppStoreFields(
    [
      'agentStatusByPaneKey',
      'repos',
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
          workspace && !workspace.isArchived ? spaceIdOfWorkspace(state, workspace, layout) : null
        if (spaceId) {
          waiting.add(spaceId)
        }
      }
      // A string keeps the result stable while the same Spaces wait.
      return [...waiting].sort().join('\n')
    }
  )
  return useMemo(() => new Set(ids ? ids.split('\n') : []), [ids])
}
