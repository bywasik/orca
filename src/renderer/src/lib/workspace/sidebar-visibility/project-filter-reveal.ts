import type { AppState } from '@/store/types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  indexHiddenProjects,
  withoutHiddenFilterRepoIds
} from '../../../../../shared/project/catalog/hidden-projects'

export type ProjectFilterRevealState = Pick<
  AppState,
  'filterRepoIds' | 'setFilterRepoIds' | 'repos'
>

type FilterScope = (
  repoId: string,
  filterRepoIds: readonly string[],
  repos: ProjectFilterRevealState['repos']
) => readonly string[]

const WHOLE_FILTER: FilterScope = (_repoId, filterRepoIds) => filterRepoIds

let idsBesideRepo = WHOLE_FILTER

/** For a sidebar that lists only some projects at a time, where the rest of the filter does nothing. */
export function scopeProjectFilter(scope: FilterScope): () => void {
  idsBesideRepo = scope
  return () => {
    idsBesideRepo = WHOLE_FILTER
  }
}

export function revealRepoInProjectFilter(state: ProjectFilterRevealState, repoId: string): void {
  if (state.filterRepoIds.length === 0 || state.filterRepoIds.includes(repoId)) {
    return
  }
  // Why: a filter that selects nothing listed is ignored, so adding one id would narrow the unfiltered view.
  const hidden = indexHiddenProjects(state.repos, LOCAL_EXECUTION_HOST_ID)
  const filterRepoIds = idsBesideRepo(repoId, state.filterRepoIds, state.repos)
  if (withoutHiddenFilterRepoIds(filterRepoIds, hidden).length === 0) {
    return
  }
  state.setFilterRepoIds([...state.filterRepoIds, repoId])
}
