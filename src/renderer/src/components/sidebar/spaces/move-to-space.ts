import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { claimingSpaceId, EMPTY_SPACE_LAYOUT, undoMove, type SpaceLayout } from './space-layout'
import { spaceName } from './space-name'
import { saveSpaces } from './space-storage'

/** For rows the user moves out of sight: says where they went and offers the way back. */
export function moveToSpace(
  edit: (layout: SpaceLayout) => SpaceLayout,
  { keys, name, spaceId }: { keys: readonly string[]; name: string; spaceId: string }
): boolean {
  let before = EMPTY_SPACE_LAYOUT
  let after = EMPTY_SPACE_LAYOUT
  const saved = saveSpaces((layout) => {
    before = layout
    after = edit(layout)
    return after
  })
  const target = after.spaces.find((space) => space.id === spaceId)
  if (
    saved &&
    target &&
    keys.some((key) => claimingSpaceId(before, key) !== claimingSpaceId(after, key))
  ) {
    toast.success(
      translate('sidebar.spaces.moved', '{{name}} moved to {{space}}', {
        name,
        space: spaceName(target, translate)
      }),
      {
        action: {
          label: translate('common.undo', 'Undo'),
          onClick: () => saveSpaces((layout) => undoMove(layout, keys, before, after))
        }
      }
    )
  }
  return saved
}
