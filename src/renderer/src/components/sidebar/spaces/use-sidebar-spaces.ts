import { useEffect } from 'react'
import { SPACE_SWIPE_ATTR } from '#shared/history-swipe/space-swipe'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { hasSpaces } from './space-layout'
import { useSpaces } from './space-storage'
import { followWorkspaceSpaces } from './space-switching'

/** Runs Spaces for the main sidebar; while its lists show, the result marks where a swipe works. */
export function useSidebarSpaces(enabled: boolean, listsShown: boolean): Record<string, string> {
  const spaces = useSpaces()
  const on = enabled && isMainWindow() && hasSpaces(spaces.layout)
  useEffect(() => (on ? followWorkspaceSpaces() : undefined), [on])
  return on && listsShown ? { [SPACE_SWIPE_ATTR]: '' } : {}
}
