import { useTranslate } from '@/i18n/use-translate'
import { useConfirmationDialog } from '@/lib/confirmation/confirmation-dialog-context'
import { saveMove } from './move-to-space'
import { DEFAULT_SPACE_ID, removeSpace, type Space } from '@/lib/spaces/space-layout'
import { spaceName } from './space-name'
import { readSpaces } from '@/lib/spaces/space-storage'
import { startSpaceChange } from './space-switching'

export function useDeleteSpace(): (space: Space) => Promise<void> {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  return async (space) => {
    const confirmed = await confirm({
      title: t('sidebar.spaces.deleteTitle', 'Delete {{name}}?', { name: spaceName(space, t) }),
      description: t(
        'sidebar.spaces.deleteDescription',
        'Its projects, threads, and bots move to {{space}}. Nothing is removed from disk.',
        { space: spaceName(readSpaces().layout.spaces[0], t) }
      ),
      confirmLabel: t('sidebar.spaces.delete', 'Delete Space'),
      confirmVariant: 'destructive'
    })
    if (!confirmed) {
      return
    }
    const wasActive = readSpaces().active.id === space.id
    if (saveMove((layout) => removeSpace(layout, space.id)) && wasActive) {
      startSpaceChange(DEFAULT_SPACE_ID).showList()
    }
  }
}
