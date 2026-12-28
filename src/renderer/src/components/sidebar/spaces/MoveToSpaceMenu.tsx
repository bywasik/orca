import { GalleryHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import type { ProjectGroup } from '#shared/project/groups/project-group-types'
import { getProjectGroupSubtreeIds } from '#shared/project/groups/project-groups'
import type { Repo } from '#shared/repository/repo-types'
import { getProjectGroupExecutionHostIdForRows } from '#shared/sidebar-list/hosts/host-filtering'
import { useTranslate } from '@/i18n/use-translate'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  DEFAULT_SPACE_ID,
  groupSpaceKey,
  hasSpaces,
  moveKeysToSpace,
  projectSpaceKey,
  spaceIdOfKey
} from './space-layout'
import { openSpaceDialog } from './space-dialog-state'
import { spaceName } from './space-name'
import { groupsById, spaceIdOfGroup } from './space-scope'
import { saveSpaces, useSpaces } from './space-storage'
import { useDeleteSpace } from './use-delete-space'
import { SpaceGlyph } from './SpaceGlyph'

/** `keys`: everything the row stands for, which moves together out of `spaceId`. */
function MoveToSpaceMenu({
  keys,
  spaceId,
  label
}: {
  keys: readonly string[]
  spaceId: string
  label?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const { layout } = useSpaces()
  if (!isMainWindow()) {
    return null
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <GalleryHorizontal className="size-3.5" />
        {label ?? t('sidebar.spaces.moveTo', 'Move to Space')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent scrollable>
        {hasSpaces(layout) ? (
          <>
            <DropdownMenuRadioGroup
              value={spaceId}
              onValueChange={(id) => saveSpaces((current) => moveKeysToSpace(current, keys, id))}
            >
              {layout.spaces.map((space) => (
                <DropdownMenuRadioItem key={space.id} value={space.id}>
                  <SpaceGlyph emoji={space.emoji} />
                  {spaceName(space, t)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onSelect={() => openSpaceDialog({ kind: 'new', keys })}>
          <Plus className="size-3.5" />
          {t('sidebar.spaces.newEllipsis', 'New Space…')}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

export function MoveProjectToSpaceMenu({
  repos,
  label
}: {
  repos: readonly [Repo, ...Repo[]]
  label?: string
}): React.JSX.Element | null {
  const { layout } = useSpaces()
  return (
    <MoveToSpaceMenu
      keys={repos.map((repo) => projectSpaceKey(repo))}
      spaceId={spaceIdOfKey(layout, projectSpaceKey(repos[0]))}
      label={label}
    />
  )
}

export function MoveGroupToSpaceMenu({ groupId }: { groupId: string }): React.JSX.Element | null {
  const { layout } = useSpaces()
  const groups = useAppStoreKey('projectGroups')
  const repos = useAppStoreKey('repos')
  const group = groups.find(({ id }) => id === groupId)
  if (!group) {
    return null
  }
  const ids = getProjectGroupSubtreeIds(groups, groupId)
  const hostIdOf = (member: ProjectGroup) =>
    getProjectGroupExecutionHostIdForRows(member, LOCAL_EXECUTION_HOST_ID)
  const keys = [
    ...groups
      .filter(({ id }) => ids.has(id))
      .map((member) => groupSpaceKey(hostIdOf(member), member.id)),
    ...repos
      .filter((repo) => repo.projectGroupId && ids.has(repo.projectGroupId))
      .map((repo) => projectSpaceKey(repo))
  ]
  const spaceId = spaceIdOfGroup(layout, groupsById(groups), groupId, hostIdOf(group))
  return <MoveToSpaceMenu keys={keys} spaceId={spaceId} />
}

/** The sidebar options' Space actions, so none needs a right-click on an icon. */
export function SpaceMenuItems(): React.JSX.Element | null {
  const t = useTranslate()
  const deleteSpace = useDeleteSpace()
  const { layout, active } = useSpaces()
  return isMainWindow() ? (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => openSpaceDialog({ kind: 'new', keys: [] })}>
        <GalleryHorizontal />
        {t('sidebar.spaces.newEllipsis', 'New Space…')}
      </DropdownMenuItem>
      {hasSpaces(layout) ? (
        <DropdownMenuItem onSelect={() => openSpaceDialog({ kind: 'edit', space: active })}>
          <Pencil />
          {t('sidebar.spaces.edit', 'Edit Space')}
        </DropdownMenuItem>
      ) : null}
      {active.id === DEFAULT_SPACE_ID ? null : (
        <DropdownMenuItem variant="destructive" onSelect={() => void deleteSpace(active)}>
          <Trash2 />
          {t('sidebar.spaces.delete', 'Delete Space')}
        </DropdownMenuItem>
      )}
    </>
  ) : null
}
