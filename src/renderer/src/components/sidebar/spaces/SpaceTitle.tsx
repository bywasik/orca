import { useTranslate } from '@/i18n/use-translate'
import type { Space } from '@/lib/spaces/space-layout'
import { spaceName } from './space-name'

export function SpaceTitle({ space }: { space: Space }): React.JSX.Element {
  return (
    <div className="flex h-7 min-w-0 shrink-0 items-center px-4 text-xs font-semibold text-worktree-sidebar-foreground select-none">
      <span className="truncate">{spaceName(space, useTranslate())}</span>
    </div>
  )
}
