import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import { findIndexedRepoOwnerForHost } from '@/lib/workspace/ownership/repo-owner-index'
import type { AppState } from '@/store/types'
import { botSpaceKey, projectSpaceKey } from './space-layout'

export type SpaceBot = { hostId: ExecutionHostId; id: string; projectId?: string | null }
export type SpaceBotCatalog = Pick<AppState, 'repos' | 'projects'>

/** What decides a bot's Space: its project, or the bot itself when it has none here. */
export function spaceKeyOfBot({ repos, projects }: SpaceBotCatalog, bot: SpaceBot): string {
  const project = bot.projectId && projects.find(({ id }) => id === bot.projectId?.trim())
  const repoIds = project
    ? [...project.sourceRepoIds, ...(project.members ?? []).flatMap(({ repoId }) => repoId ?? [])]
    : []
  // The project's copy on the bot's own computer is the one it works in.
  const repo =
    repoIds.map((id) => findIndexedRepoOwnerForHost(repos, id, bot.hostId)).find(Boolean) ??
    repos.find(({ id }) => repoIds.includes(id))
  return repo ? projectSpaceKey(repo) : botSpaceKey(bot)
}
