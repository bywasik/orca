import { GalleryHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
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
import { botSidebarEntryKey } from '@/components/bots/hosts/bot-sidebar-entry-keys'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { copiesOnOtherHosts } from '@/lib/spaces/claim-added-projects'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { spaceKeyOfBot } from '@/lib/spaces/bot-space-key'
import {
  botSpaceKey,
  DEFAULT_SPACE_ID,
  groupSpaceKey,
  hasSpaces,
  moveKeysToSpace,
  projectSpaceKey,
  spaceIdOfKey
} from '@/lib/spaces/space-layout'
import { openSpaceDialog } from './space-dialog-state'
import { spaceName } from './space-name'
import { moveToSpace } from './move-to-space'
import { spaceIdOfListedGroup } from '@/lib/spaces/space-scope'
import { useSpaces } from '@/lib/spaces/space-storage'
import { useDeleteSpace } from './use-delete-space'
import { SpaceGlyph } from './SpaceGlyph'

const DROPDOWN = {
  Item: DropdownMenuItem,
  RadioGroup: DropdownMenuRadioGroup,
  RadioItem: DropdownMenuRadioItem,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubContent: DropdownMenuSubContent,
  SubTrigger: DropdownMenuSubTrigger
}
const CONTEXT = {
  Item: ContextMenuItem,
  RadioGroup: ContextMenuRadioGroup,
  RadioItem: ContextMenuRadioItem,
  Separator: ContextMenuSeparator,
  Sub: ContextMenuSub,
  SubContent: ContextMenuSubContent,
  SubTrigger: ContextMenuSubTrigger
}

function MoveToSpaceMenu({
  keys,
  name,
  spaceId,
  label,
  context = false
}: {
  keys: readonly string[]
  name: string
  spaceId: string
  label?: string
  context?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const { layout } = useSpaces()
  if (!isMainWindow()) {
    return null
  }
  const Menu = context ? CONTEXT : DROPDOWN
  return (
    <Menu.Sub>
      <Menu.SubTrigger>
        <GalleryHorizontal className="size-3.5" />
        {label ?? t('sidebar.spaces.moveTo', 'Move to Space')}
      </Menu.SubTrigger>
      <Menu.SubContent scrollable>
        {hasSpaces(layout) ? (
          <>
            <Menu.RadioGroup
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
                <Menu.RadioItem key={space.id} value={space.id}>
                  <SpaceGlyph emoji={space.emoji} className="text-muted-foreground" />
                  <span className="max-w-48 truncate">{spaceName(space, t)}</span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.Separator />
          </>
        ) : null}
        <Menu.Item onSelect={() => openSpaceDialog({ kind: 'new', keys, name })}>
          <Plus className="size-3.5" />
          {t('sidebar.spaces.newEllipsis', 'New Space…')}
        </Menu.Item>
      </Menu.SubContent>
    </Menu.Sub>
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
  const catalog = { projects: useAppStoreKey('projects'), repos: useAppStoreKey('repos') }
  // One project can be on several computers, and a menu may know only one of them.
  const copies = repos.flatMap((repo) => [repo, ...copiesOnOtherHosts(catalog, repo)])
  return (
    <MoveToSpaceMenu
      keys={[...new Set(copies.map(projectSpaceKey))]}
      name={repos[0].displayName}
      spaceId={spaceIdOfKey(layout, projectSpaceKey(repos[0]))}
      label={label}
    />
  )
}

/** A bot with a project is listed wherever that project is. */
export function MoveBotsToSpaceMenu({
  rowKeys
}: {
  rowKeys: readonly string[]
}): React.JSX.Element | null {
  const t = useTranslate()
  const { layout } = useSpaces()
  const catalog = {
    repos: useAppStoreKey('repos'),
    projects: useAppStoreKey('projects')
  }
  const groups = useBotGroups()
  const bots = [...useBots(), ...groups].filter((bot) => rowKeys.includes(botSidebarEntryKey(bot)))
  const keys = bots.map(botSpaceKey)
  const movable = bots.every((bot) => spaceKeyOfBot(catalog, bot) === botSpaceKey(bot))
  return movable && keys.length > 0 ? (
    <MoveToSpaceMenu
      context
      keys={keys}
      name={
        bots.length === 1
          ? bots[0].name
          : groups.some((group) => bots.includes(group))
            ? t('bots.folders.items', '{{count}} items', { count: bots.length })
            : t('bots.folders.size', '{{count}} bots', { count: bots.length })
      }
      spaceId={spaceIdOfKey(layout, keys[0])}
    />
  ) : null
}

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
