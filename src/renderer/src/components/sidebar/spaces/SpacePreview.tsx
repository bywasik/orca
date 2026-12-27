import { useCallback, useMemo } from 'react'
import { isRepoHiddenFromProjects } from '#shared/project/catalog/hidden-projects'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { projectSpaceKey, spaceIdOfKey, type Space } from './space-layout'
import { useSpaces } from './space-storage'
import { mountSpaceView, readSpaceView } from './space-view-snapshots'
import { SpaceTitle } from './SpaceTitle'

function ProjectNames({ space }: { space: Space }): React.JSX.Element {
  const { layout } = useSpaces()
  const repos = useAppStoreKey('repos')
  const names = useMemo(
    () => [
      ...new Set(
        repos
          .filter(
            (repo) =>
              !isRepoHiddenFromProjects(repo) &&
              spaceIdOfKey(layout, projectSpaceKey(repo)) === space.id
          )
          .map((repo) => repo.displayName)
      )
    ],
    [repos, layout, space.id]
  )
  return (
    <>
      <SpaceTitle space={space} />
      <div className="flex flex-col gap-1 px-4 pt-3">
        {names.map((name) => (
          <span key={name} className="truncate text-[13px] text-muted-foreground">
            {name}
          </span>
        ))}
      </div>
    </>
  )
}

/** What a swipe pulls in: the Space as last seen, or its project names before the first visit. */
export function SpacePreview({ space }: { space: Space }): React.JSX.Element {
  const view = readSpaceView(space.id)
  const mount = useCallback(
    (node: HTMLDivElement | null) => {
      if (node && view) {
        mountSpaceView(node, view)
      }
    },
    [view]
  )
  return view ? (
    <div ref={mount} className="flex min-h-0 flex-1 flex-col" />
  ) : (
    <ProjectNames space={space} />
  )
}
