import { useCallback } from 'react'
import { appStoreActions } from '@/store/actions'
import type { CmdJProjectSearchResult } from '@/components/cmd-j/palette-project-results'
import { showSpaceOfHeader } from '@/components/sidebar/spaces/space-switching'
import type { WorktreeJumpPaletteLocalState } from '../state/use-worktree-jump-palette-local-state'

export function useWorktreeJumpProjectTargetAction({
  dismissForSelection,
  focusFallbackSurface,
  previousActiveTabTypeRef,
  previousBrowserFocusTargetRef,
  previousBrowserPageIdRef,
  previousFocusElementRef,
  previousWorktreeIdRef,
  recordFeatureInteraction,
  requestBrowserFocus,
  revealSidebarRow
}: Pick<
  WorktreeJumpPaletteLocalState,
  | 'previousActiveTabTypeRef'
  | 'previousBrowserFocusTargetRef'
  | 'previousBrowserPageIdRef'
  | 'previousFocusElementRef'
  | 'previousWorktreeIdRef'
> & {
  dismissForSelection: () => void
  focusFallbackSurface: (preferredElement?: HTMLElement | null) => void
  recordFeatureInteraction: (name: 'cmd-j') => void
  requestBrowserFocus: (req: { pageId: string; target: 'address-bar' | 'webview' }) => void
  revealSidebarRow: (
    rowKey: string,
    options?: { behavior?: 'auto' | 'smooth'; highlight?: boolean }
  ) => void
}): (result: CmdJProjectSearchResult) => void {
  return useCallback(
    (result: CmdJProjectSearchResult) => {
      // Why switch: picking a project row explicitly asks to see it in the workspace list.
      appStoreActions.setSidebarBody('workspaces')
      showSpaceOfHeader(result.rowKey, result.kind === 'project' ? result.repo : undefined)
      revealSidebarRow(result.rowKey, { behavior: 'smooth', highlight: true })
      recordFeatureInteraction('cmd-j')
      dismissForSelection()
      if (previousActiveTabTypeRef.current === 'browser' && previousBrowserPageIdRef.current) {
        requestBrowserFocus({
          pageId: previousBrowserPageIdRef.current,
          target: previousBrowserFocusTargetRef.current
        })
        return
      }
      if (previousWorktreeIdRef.current) {
        focusFallbackSurface(previousFocusElementRef.current)
      }
    },
    [
      dismissForSelection,
      focusFallbackSurface,
      previousActiveTabTypeRef,
      previousBrowserFocusTargetRef,
      previousBrowserPageIdRef,
      previousFocusElementRef,
      previousWorktreeIdRef,
      recordFeatureInteraction,
      requestBrowserFocus,
      revealSidebarRow
    ]
  )
}
