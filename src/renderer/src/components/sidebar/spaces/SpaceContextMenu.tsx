import type { ReactElement } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { openSpaceDialog } from './space-dialog-state'
import { DEFAULT_SPACE_ID, type Space } from '@/lib/spaces/space-layout'
import { useDeleteSpace } from './use-delete-space'

export function SpaceContextMenu({
  space,
  children
}: {
  space: Space
  children: ReactElement
}): React.JSX.Element {
  const t = useTranslate()
  const deleteSpace = useDeleteSpace()
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => openSpaceDialog({ kind: 'edit', space })}>
          <Pencil />
          {t('sidebar.spaces.editEllipsis', 'Edit Space…')}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => openSpaceDialog({ kind: 'new', keys: [] })}>
          <Plus />
          {t('sidebar.spaces.newEllipsis', 'New Space…')}
        </ContextMenuItem>
        {space.id === DEFAULT_SPACE_ID ? null : (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onSelect={() => void deleteSpace(space)}>
              <Trash2 />
              {t('sidebar.spaces.delete', 'Delete Space')}
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}
