import { useEffect } from 'react'
import { SPACE_SWIPE_ATTR } from '#shared/history-swipe/space-swipe'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { hasSpaces } from './space-layout'
import { useSpaces } from './space-storage'
import { followWorkspaceSpaces } from './space-switching'

const useSpacesOn = (): boolean => hasSpaces(useSpaces().layout) && isMainWindow()

/** Outside the sidebar, which pages such as Settings take away while projects still open there. */
export function SpaceFollower(): null {
  const on = useSpacesOn()
  useEffect(() => (on ? followWorkspaceSpaces() : undefined), [on])
  return null
}

/** Marks where a swipe changes Space. */
export function useSpaceSwipeArea(listsShown: boolean): Record<string, string> {
  return useSpacesOn() && listsShown ? { [SPACE_SWIPE_ATTR]: '' } : {}
}
