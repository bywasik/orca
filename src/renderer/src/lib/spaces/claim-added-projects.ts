import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import type { FolderWorkspace } from '#shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '#shared/project/groups/project-group-types'
import { getRepoHostIdentity } from '#shared/repository/repo-host-identity'
import type { Repo } from '#shared/repository/repo-types'
import {
  getFolderWorkspaceExecutionHostIdForRows,
  getProjectGroupExecutionHostIdForRows
} from '#shared/sidebar-list/hosts/host-filtering'
import type { AppState } from '@/store/types'
import { spaceKeyOfBot, type SpaceBot } from './bot-space-key'
import {
  botSpaceKey,
  chatSpaceKey,
  claimingSpaceId,
  groupSpaceKey,
  moveKeysToSpace,
  projectSpaceKey,
  spaceIdOfKey,
  type HostedRepo
} from './space-layout'
import { isScoped, readSpaces, saveSpaces } from './space-storage'

type Catalog = Pick<AppState, 'projects' | 'repos'>

/** A second clone on one computer is listed as its own project, so then none count as copies. */
export function copiesOnOtherHosts({ projects, repos }: Catalog, repo: HostedRepo): Repo[] {
  const project = projects.find(({ sourceRepoIds }) => sourceRepoIds.includes(repo.id))
  const key = projectSpaceKey(repo)
  const copies = repos.filter(
    (other) => project?.sourceRepoIds.includes(other.id) && projectSpaceKey(other) !== key
  )
  const hostIds = new Set([repo, ...copies].map(getRepoExecutionHostId))
  return hostIds.size > copies.length ? copies : []
}

/** What the user just added joins the Space on screen: in another one it would vanish. */
function claim(key: string, findCopy?: () => HostedRepo | undefined): void {
  const spaces = readSpaces()
  if (!isScoped(spaces) || claimingSpaceId(spaces.layout, key) !== undefined) {
    return
  }
  const copy = findCopy?.()
  const spaceId = copy ? spaceIdOfKey(spaces.layout, projectSpaceKey(copy)) : spaces.active.id
  saveSpaces((layout) => moveKeysToSpace(layout, [key], spaceId))
}

/** A project joins its copies on other computers first. */
export function claimAddedProject(catalog: Catalog, repo: HostedRepo): void {
  claim(projectSpaceKey(repo), () => copiesOnOtherHosts(catalog, repo)[0])
}

/** Call before the request: a list refresh can show the new project before the answer comes. */
export function claimIfAdded(getCatalog: () => Catalog): (repo: Repo) => void {
  const known = new Set(getCatalog().repos.map(getRepoHostIdentity))
  return (repo) => {
    if (!known.has(getRepoHostIdentity(repo))) {
      claimAddedProject(getCatalog(), repo)
    }
  }
}

export function claimCreatedGroup(group: ProjectGroup): void {
  claim(
    groupSpaceKey(getProjectGroupExecutionHostIdForRows(group, LOCAL_EXECUTION_HOST_ID), group.id)
  )
}

export function claimCreatedChat(
  folderWorkspace: FolderWorkspace,
  projectGroups: readonly ProjectGroup[]
): void {
  const hostId = getFolderWorkspaceExecutionHostIdForRows({
    folderWorkspace,
    projectGroup: projectGroups.find(({ id }) => id === folderWorkspace.projectGroupId),
    defaultHostId: LOCAL_EXECUTION_HOST_ID
  })
  claim(chatSpaceKey(hostId, folderWorkspace.id))
}

/** A bot with a project here is listed with it, so it needs no Space of its own. */
export function claimCreatedBot(catalog: Catalog, bot: SpaceBot): void {
  const key = botSpaceKey(bot)
  if (spaceKeyOfBot(catalog, bot) === key) {
    claim(key)
  }
}

export function claimCreatedBotGroup(group: Pick<SpaceBot, 'hostId' | 'id'>): void {
  claim(botSpaceKey(group))
}
