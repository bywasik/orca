import { useMemo } from 'react'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import type { FolderWorkspace } from '#shared/folder-workspaces/folder-workspace-types'
import { projectGroupIdFromRepoId } from '#shared/folder-workspaces/folder-workspace-worktree'
import { isThreadHomeRequestOrGroup } from '#shared/folder-workspaces/thread-home'
import { getNewWorkspaceDialogEligibleRepos } from '#shared/new-workspace/new-workspace-dialog-repo'
import { isRepoHiddenFromProjects } from '#shared/project/catalog/hidden-projects'
import type { ProjectGroup } from '#shared/project/groups/project-group-types'
import type { Repo } from '#shared/repository/repo-types'
import {
  getFolderWorkspaceExecutionHostIdForRows,
  getProjectGroupExecutionHostIdForRows
} from '#shared/sidebar-list/hosts/host-filtering'
import { parseWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import type { Worktree } from '#shared/worktree/types'
import { findIndexedRepoOwnerForHost } from '@/lib/workspace/ownership/repo-owner-index'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { getIndexedRepoMap } from '@/store/repos/repository-catalog-index'
import type { AppState } from '@/store/types'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { spaceBotOfWorkspace, spaceKeyOfBot, useBotLists, type BotLists } from './space-bots'
import {
  chatSpaceKey,
  claimingSpaceId,
  DEFAULT_SPACE_ID,
  groupSpaceKey,
  hasSpaces,
  projectSpaceKey,
  spaceIdOfKey,
  type SpaceLayout
} from './space-layout'
import { readSpaces, useSpaces, type SpaceSnapshot } from './space-storage'

const isScoped = ({ layout }: SpaceSnapshot): boolean => hasSpaces(layout) && isMainWindow()

const repoCache = new WeakMap<readonly Repo[], { revision: number; scoped: Repo[] }>()

/** Another Space's projects read as hidden, for building lists only: never write these back. */
function spaceScopedRepos<T extends readonly Repo[]>(repos: T, spaces: SpaceSnapshot): T | Repo[] {
  if (!isScoped(spaces)) {
    return repos
  }
  const hit = repoCache.get(repos)
  if (hit?.revision === spaces.revision) {
    return hit.scoped
  }
  const scoped = repos.map((repo) =>
    spaceIdOfKey(spaces.layout, projectSpaceKey(repo)) === spaces.active.id
      ? repo
      : { ...repo, hiddenAt: repo.hiddenAt ?? 0 }
  )
  repoCache.set(repos, { revision: spaces.revision, scoped })
  return scoped
}

/** A group without its own Space follows its nearest parent that has one. */
export function spaceIdOfGroup(
  layout: SpaceLayout,
  groups: ReadonlyMap<string, ProjectGroup>,
  groupId: string,
  hostId: ExecutionHostId
): string {
  const seen = new Set<string>()
  let id: string | null | undefined = groupId
  while (id && !seen.has(id)) {
    seen.add(id)
    const spaceId = claimingSpaceId(layout, groupSpaceKey(hostId, id))
    if (spaceId) {
      return spaceId
    }
    id = groups.get(id)?.parentGroupId
  }
  return DEFAULT_SPACE_ID
}

export const groupsById = (groups: readonly ProjectGroup[]): ReadonlyMap<string, ProjectGroup> =>
  new Map(groups.map((group) => [group.id, group]))

/** The groups with a header in the active Space: its own, and any holding one of its projects. */
function spaceScopedGroups<T extends readonly ProjectGroup[]>(
  projectGroups: T,
  repos: readonly Repo[],
  spaces: SpaceSnapshot
): T | ProjectGroup[] {
  if (!isScoped(spaces)) {
    return projectGroups
  }
  const { layout, active } = spaces
  const byId = groupsById(projectGroups)
  const listed = new Set<string>()
  const list = (groupId: string | null | undefined): void => {
    for (let id = groupId; id && !listed.has(id); id = byId.get(id)?.parentGroupId) {
      listed.add(id)
    }
  }
  for (const repo of repos) {
    if (spaceIdOfKey(layout, projectSpaceKey(repo)) === active.id) {
      list(repo.projectGroupId)
    }
  }
  for (const group of projectGroups) {
    const hostId = getProjectGroupExecutionHostIdForRows(group, LOCAL_EXECUTION_HOST_ID)
    if (spaceIdOfGroup(layout, byId, group.id, hostId) === active.id) {
      list(group.id)
    }
  }
  return projectGroups.filter((group) => listed.has(group.id))
}

function spaceScopedFolders<T extends readonly FolderWorkspace[]>(
  folderWorkspaces: T,
  projectGroups: readonly ProjectGroup[],
  spaces: SpaceSnapshot
): T | FolderWorkspace[] {
  if (!isScoped(spaces)) {
    return folderWorkspaces
  }
  const byId = groupsById(projectGroups)
  return folderWorkspaces.filter((workspace) => {
    const hostId = getFolderWorkspaceExecutionHostIdForRows({
      folderWorkspace: workspace,
      projectGroup: byId.get(workspace.projectGroupId),
      defaultHostId: LOCAL_EXECUTION_HOST_ID
    })
    const spaceId = isThreadHomeRequestOrGroup(workspace.projectGroupId)
      ? spaceIdOfKey(spaces.layout, chatSpaceKey(hostId, workspace.id))
      : spaceIdOfGroup(spaces.layout, byId, workspace.projectGroupId, hostId)
    return spaceId === spaces.active.id
  })
}

export const spaceIdOfListedGroup = (
  layout: SpaceLayout,
  projectGroups: readonly ProjectGroup[],
  group: ProjectGroup
): string =>
  spaceIdOfGroup(
    layout,
    groupsById(projectGroups),
    group.id,
    getProjectGroupExecutionHostIdForRows(group, LOCAL_EXECUTION_HOST_ID)
  )

export function useReposHiddenOutsideSpace(repos: readonly Repo[]): readonly Repo[] {
  const spaces = useSpaces()
  return useMemo(() => spaceScopedRepos(repos, spaces), [repos, spaces])
}

export function useReposInSpace(repos: readonly Repo[]): readonly Repo[] {
  const spaces = useSpaces()
  return useMemo(
    () =>
      isScoped(spaces)
        ? repos.filter(
            (repo) => spaceIdOfKey(spaces.layout, projectSpaceKey(repo)) === spaces.active.id
          )
        : repos,
    [repos, spaces]
  )
}

/** With nothing open, a new workspace starts in the Space on screen; without Spaces, Orca picks. */
export function useFirstRepoIdInSpace(): string | undefined {
  const spaces = useSpaces()
  const listed = useReposInSpace(useAppStoreKey('repos'))
  return isScoped(spaces)
    ? getNewWorkspaceDialogEligibleRepos(listed).find((repo) => !isRepoHiddenFromProjects(repo))?.id
    : undefined
}

/** A project filter only counts in the Spaces that list one of its projects. */
export function filterIdsInSpaceOf(
  repoId: string,
  filterRepoIds: readonly string[],
  repos: readonly Repo[]
): readonly string[] {
  const { layout } = readSpaces()
  const spaceIds = new Map(
    repos.map((repo) => [repo.id, spaceIdOfKey(layout, projectSpaceKey(repo))])
  )
  return filterRepoIds.filter((id) => spaceIds.get(id) === spaceIds.get(repoId))
}

/** Clearing the filter in one Space keeps what the others had picked. */
export function filterIdsOutsideSpace(
  filterRepoIds: readonly string[],
  repos: readonly Repo[]
): string[] {
  const spaces = readSpaces()
  if (!isScoped(spaces)) {
    return []
  }
  const here = new Set(
    repos
      .filter((repo) => spaceIdOfKey(spaces.layout, projectSpaceKey(repo)) === spaces.active.id)
      .map((repo) => repo.id)
  )
  return filterRepoIds.filter((id) => !here.has(id))
}

export function useSpaceScopedGroups(
  projectGroups: readonly ProjectGroup[],
  repos: readonly Repo[]
): readonly ProjectGroup[] {
  const spaces = useSpaces()
  return useMemo(
    () => spaceScopedGroups(projectGroups, repos, spaces),
    [projectGroups, repos, spaces]
  )
}

export function useSpaceScopedFolders<T extends readonly FolderWorkspace[]>(
  folderWorkspaces: T
): T | FolderWorkspace[] {
  const spaces = useSpaces()
  const projectGroups = useAppStoreKey('projectGroups')
  return useMemo(
    () => spaceScopedFolders(folderWorkspaces, projectGroups, spaces),
    [folderWorkspaces, projectGroups, spaces]
  )
}

export type SpaceCatalogState = Pick<AppState, 'repos' | 'projects' | 'projectGroups'>

/** The Space listing a workspace; null for one no Space owns. A bot's are where the bot is. */
export function spaceIdOfWorkspace(
  { repos, projects, projectGroups }: SpaceCatalogState,
  workspace: Pick<Worktree, 'id' | 'repoId' | 'hostId' | 'botOwner'>,
  layout: SpaceLayout,
  botLists?: BotLists
): string | null {
  const bot = spaceBotOfWorkspace(workspace, botLists)
  if (bot) {
    return bot === 'missing' ? null : spaceIdOfKey(layout, spaceKeyOfBot({ repos, projects }, bot))
  }
  const groupId = projectGroupIdFromRepoId(workspace.repoId)
  const hostId = workspace.hostId ?? LOCAL_EXECUTION_HOST_ID
  if (groupId && isThreadHomeRequestOrGroup(groupId)) {
    const scope = parseWorkspaceKey(workspace.id)
    return scope?.type === 'folder'
      ? spaceIdOfKey(layout, chatSpaceKey(hostId, scope.folderWorkspaceId))
      : null
  }
  if (groupId) {
    const byId = groupsById(projectGroups)
    return byId.has(groupId) ? spaceIdOfGroup(layout, byId, groupId, hostId) : null
  }
  const repo =
    findIndexedRepoOwnerForHost(repos, workspace.repoId, hostId) ??
    getIndexedRepoMap(repos).get(workspace.repoId)
  return repo ? spaceIdOfKey(layout, projectSpaceKey(repo)) : null
}

/** Tells if the active Space lists a workspace, one no Space owns included; null lists everything. */
export function useInActiveSpace(): ((workspace: Worktree) => boolean) | null {
  const spaces = useSpaces()
  const repos = useAppStoreKey('repos')
  const projects = useAppStoreKey('projects')
  const projectGroups = useAppStoreKey('projectGroups')
  const botLists = useBotLists()
  return useMemo(() => {
    if (!isScoped(spaces)) {
      return null
    }
    const catalog = { repos, projects, projectGroups }
    return (workspace) => {
      const spaceId = spaceIdOfWorkspace(catalog, workspace, spaces.layout, botLists)
      return spaceId === null || spaceId === spaces.active.id
    }
  }, [spaces, repos, projects, projectGroups, botLists])
}

/** The store as the active Space's list reads it, for list builders that take the whole state. */
export function withSpaceScopedCatalog(state: AppState): AppState {
  const spaces = readSpaces()
  if (!isScoped(spaces)) {
    return state
  }
  const { repos, projectGroups, folderWorkspaces } = state
  return {
    ...state,
    repos: spaceScopedRepos(repos, spaces),
    projectGroups: spaceScopedGroups(projectGroups, repos, spaces),
    folderWorkspaces: spaceScopedFolders(folderWorkspaces, projectGroups, spaces)
  }
}
