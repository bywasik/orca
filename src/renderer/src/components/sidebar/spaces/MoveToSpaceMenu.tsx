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
import { moveToSpace } from './move-to-space'
import { spaceIdOfListedGroup } from './space-scope'
import { useSpaces } from './space-storage'
import { useDeleteSpace } from './use-delete-space'
import { SpaceGlyph } from './SpaceGlyph'

/** `keys`: everything the row stands for, which moves together out of `spaceId`. */
function MoveToSpaceMenu({
  keys,
  name,
  spaceId,
  label
}: {
  keys: readonly string[]
  name: string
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
              onValueChange={(id) => {
                if (id !== spaceId) {
                  moveToSpace((current) => moveKeysToSpace(current, keys, id), {
                    keys,
                    name,
                    spaceId: id
                  })
                }
              }}
            >
              {layout.spaces.map((space) => (
                <DropdownMenuRadioItem key={space.id} value={space.id}>
                  <SpaceGlyph emoji={space.emoji} className="text-muted-foreground" />
                  {spaceName(space, t)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onSelect={() => openSpaceDialog({ kind: 'new', keys, name })}>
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
      name={repos[0].displayName}
      spaceId={spaceIdOfKey(layout, projectSpaceKey(repos[0]))}
      label={label}
    />
  )
}

/** Moves what the row shows here; members that another Space lists stay there. */
export function MoveGroupToSpaceMenu({ groupId }: { groupId: string }): React.JSX.Element | null {
  const { layout, active } = useSpaces()
  const groups = useAppStoreKey('projectGroups')
  const repos = useAppStoreKey('repos')
  const group = groups.find(({ id }) => id === groupId)
  if (!group) {
    return null
  }
  const ids = getProjectGroupSubtreeIds(groups, groupId)
  const keys = [
    ...groups
      .filter(
        (member) => ids.has(member.id) && spaceIdOfListedGroup(layout, groups, member) === active.id
      )
      .map((member) =>
        groupSpaceKey(
          getProjectGroupExecutionHostIdForRows(member, LOCAL_EXECUTION_HOST_ID),
          member.id
        )
      ),
    ...repos
      .filter((repo) => repo.projectGroupId && ids.has(repo.projectGroupId))
      .map((repo) => projectSpaceKey(repo))
      .filter((key) => spaceIdOfKey(layout, key) === active.id)
  ]
  return <MoveToSpaceMenu keys={keys} name={group.name} spaceId={active.id} />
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
        <Plus />
        {t('sidebar.spaces.newEllipsis', 'New Space…')}
      </DropdownMenuItem>
      {hasSpaces(layout) ? (
        <DropdownMenuItem onSelect={() => openSpaceDialog({ kind: 'edit', space: active })}>
          <Pencil />
          {t('sidebar.spaces.editEllipsis', 'Edit Space…')}
        </DropdownMenuItem>
      ) : null}
      {active.id === DEFAULT_SPACE_ID ? null : (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => void deleteSpace(active)}>
            <Trash2 />
            {t('sidebar.spaces.delete', 'Delete Space')}
          </DropdownMenuItem>
        </>
      )}
    </>
  ) : null
}
