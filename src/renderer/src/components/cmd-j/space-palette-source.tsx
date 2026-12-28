import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { appStoreActions } from '@/store/actions'
import { hasSpaces } from '../sidebar/spaces/space-layout'
import { spaceName } from '../sidebar/spaces/space-name'
import { slideToSpace } from '../sidebar/spaces/space-slide'
import { useSpaces } from '../sidebar/spaces/space-storage'
import { SpaceGlyph } from '../sidebar/spaces/SpaceGlyph'
import {
  matchPaletteExtraFields,
  type PaletteExtraResult,
  type PaletteExtraSource
} from './palette-extra-results'

/** Spaces in Cmd+J, for a typed query only; typing "space" lists them all. */
export function useSpacePaletteSource({
  query,
  visible
}: {
  query: string
  visible: boolean
}): PaletteExtraSource | null {
  const t = useTranslate()
  const { layout } = useSpaces()
  const shown = hasSpaces(layout) && isMainWindow()
  const results = useMemo((): PaletteExtraResult[] => {
    if (!shown || !visible || !query.trim()) {
      return []
    }
    const line = t('sidebar.spaces.paletteLine', 'Space')
    return layout.spaces.flatMap((space, order): PaletteExtraResult[] => {
      const id = `space:${space.id}`
      const title = spaceName(space, t)
      const match = matchPaletteExtraFields(
        id,
        [
          { id: 'name', text: title, role: 'primary' },
          { id: 'line', text: line, role: 'secondary' }
        ],
        query
      )
      return match
        ? [
            {
              id,
              title,
              titleRanges: match.rangesByField.get('name') ?? [],
              rank: match.rank,
              qualityClass: match.qualityClass,
              lastActiveAt: null,
              order,
              leading: <SpaceGlyph emoji={space.emoji} />,
              line,
              onSelect: () => {
                appStoreActions.setSidebarBody('workspaces')
                slideToSpace(space.id)
              }
            }
          ]
        : []
    })
  }, [layout, query, shown, t, visible])
  return useMemo(
    () =>
      shown
        ? {
            id: 'spaces',
            sectionLabel: (translate) => translate('sidebar.spaces.label', 'Spaces'),
            emptyQueryCap: 0,
            typedPlacement: 'after-workspaces',
            leadsOnTie: false,
            results
          }
        : null,
    [results, shown]
  )
}
