import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import {
  claimingSpaceId,
  EMPTY_SPACE_LAYOUT,
  projectSpaceKey,
  spaceIdOfKey,
  undoMove,
  type SpaceLayout
} from '@/lib/spaces/space-layout'
import { spaceName } from './space-name'
import { readSpaces, saveSpaces } from '@/lib/spaces/space-storage'

const spaceIdsByRepo = (layout: SpaceLayout): ReadonlyMap<string, string> =>
  new Map(
    useAppStore
      .getState()
      .repos.map((repo) => [repo.id, spaceIdOfKey(layout, projectSpaceKey(repo))])
  )

/** A filter that came along would hide the rest of a Space that had none. Returns the way back. */
function leaveFilterBehind(before: SpaceLayout, after: SpaceLayout): () => void {
  const was = spaceIdsByRepo(before)
  const now = spaceIdsByRepo(after)
  const { filterRepoIds, setFilterRepoIds } = useAppStore.getState()
  const stayed = filterRepoIds.filter((id) => was.get(id) === now.get(id))
  const filtered = new Set(stayed.map((id) => now.get(id)))
  const kept = filterRepoIds.filter((id) => stayed.includes(id) || filtered.has(now.get(id)))
  if (kept.length < filterRepoIds.length) {
    setFilterRepoIds(kept)
  }
  return () => {
    const back = spaceIdsByRepo(readSpaces().layout)
    const current = useAppStore.getState().filterRepoIds
    const returned = filterRepoIds.filter(
      (id) => !kept.includes(id) && !current.includes(id) && back.get(id) === was.get(id)
    )
    if (returned.length > 0) {
      setFilterRepoIds([...current, ...returned])
    }
  }
}

export function saveMove(
  edit: (layout: SpaceLayout) => SpaceLayout
): { before: SpaceLayout; after: SpaceLayout; restoreFilter: () => void } | null {
  let before = EMPTY_SPACE_LAYOUT
  let after = EMPTY_SPACE_LAYOUT
  const saved = saveSpaces((layout) => {
    before = layout
    after = edit(layout)
    return after
  })
  return saved ? { before, after, restoreFilter: leaveFilterBehind(before, after) } : null
}

export function moveToSpace(
  edit: (layout: SpaceLayout) => SpaceLayout,
  { keys, name, spaceId }: { keys: readonly string[]; name: string; spaceId: string }
): boolean {
  const move = saveMove(edit)
  if (!move) {
    return false
  }
  const { before, after, restoreFilter } = move
  const target = after.spaces.find((space) => space.id === spaceId)
  if (target && keys.some((key) => claimingSpaceId(before, key) !== claimingSpaceId(after, key))) {
    toast.success(
      translate('sidebar.spaces.moved', '{{name}} moved to {{space}}', {
        name,
        space: spaceName(target, translate)
      }),
      {
        action: {
          label: translate('common.undo', 'Undo'),
          onClick: () => {
            if (saveSpaces((layout) => undoMove(layout, keys, before, after))) {
              restoreFilter()
            }
          }
        }
      }
    )
  }
  return true
}
