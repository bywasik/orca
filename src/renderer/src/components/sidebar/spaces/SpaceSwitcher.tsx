import { useEffect, useEffectEvent, useRef } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { openKeyboardContextMenu } from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useCreateRowScroller } from '@/components/tab-bar/create-menu/use-create-row-scroller'
import { getTabStripScrollMaskClassName } from '@/components/tab-bar/strip/tab-strip-scroll-metrics'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useIsolatedStatusAnnouncement } from '@/hooks/use-status-announcement'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { DEFAULT_SPACE_ID, hasSpaces, type Space } from './space-layout'
import { openSpaceDialog } from './space-dialog-state'
import { spaceName } from './space-name'
import { useSpaces, type SpaceSnapshot } from './space-storage'
import { setSpaceRowCrowded } from './space-finder'
import { slideToSpace, useHeadingSpaceId } from './space-slide'
import { SpaceGlyph } from './SpaceGlyph'
import { SpaceFinder } from './SpaceFindPopover'
import { useDeleteSpace } from './use-delete-space'
import { useWaitingSpaces } from './use-waiting-spaces'

function SpaceButton({
  space,
  active,
  waiting
}: {
  space: Space
  active: boolean
  waiting: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const deleteSpace = useDeleteSpace()
  const name = spaceName(space, t)
  const label = waiting
    ? t('sidebar.spaces.waiting', '{{name}}: an agent needs you', { name })
    : name
  return (
    <ContextMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <ContextMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={label}
              aria-current={active ? 'true' : undefined}
              className="relative min-w-4 shrink after:absolute after:inset-y-0 after:-inset-x-0.5"
              onClick={() => slideToSpace(space.id)}
              onKeyDown={openKeyboardContextMenu}
            >
              <SpaceGlyph
                emoji={space.emoji}
                className={cn(
                  active
                    ? 'text-foreground'
                    : space.emoji && 'opacity-55 grayscale dark:opacity-75 dark:brightness-150'
                )}
              />
              {waiting ? (
                <span
                  aria-hidden
                  className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-agent-question"
                />
              ) : null}
            </Button>
          </ContextMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => openSpaceDialog({ kind: 'edit', space })}>
          <Pencil />
          {t('sidebar.spaces.edit', 'Edit Space')}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => openSpaceDialog({ kind: 'new', keys: [] })}>
          <Plus />
          {t('sidebar.spaces.newEllipsis', 'New Space…')}
        </ContextMenuItem>
        {space.id === DEFAULT_SPACE_ID ? null : (
          <ContextMenuItem variant="destructive" onSelect={() => void deleteSpace(space)}>
            <Trash2 />
            {t('sidebar.spaces.delete', 'Delete Space')}
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function SpaceBar({ layout, active, peeking }: SpaceSnapshot): React.JSX.Element {
  const t = useTranslate()
  const waiting = useWaitingSpaces(layout)
  const currentId = useHeadingSpaceId() ?? active.id
  const { attachScroller, overflow, revealIcon } = useCreateRowScroller()
  const currentIndex = layout.spaces.findIndex((space) => space.id === currentId)
  const reveal = useEffectEvent(revealIcon)
  useEffect(() => {
    if (!peeking) {
      reveal(currentIndex)
    }
  }, [currentIndex, peeking])
  // With the rail on there is no toolbar below, so the row has the list's button itself.
  const railVisible = useAppStoreFields(['settings', 'appRailIntroStage'], selectAppRailVisible)
  useEffect(() => {
    setSpaceRowCrowded(overflow.hasOverflow)
    return () => setSpaceRowCrowded(false)
  }, [overflow.hasOverflow])
  const { announce, statusRegion } = useIsolatedStatusAnnouncement()
  const activeName = spaceName(active, t)
  const announced = useRef(activeName)
  useEffect(() => {
    if (!peeking && announced.current !== activeName) {
      announced.current = activeName
      announce(activeName)
    }
  }, [activeName, announce, peeking])
  return (
    <nav aria-label={t('sidebar.spaces.label', 'Spaces')} className="mx-2 flex items-center gap-1">
      <div
        ref={attachScroller}
        // A swipe over a row that scrolls moves the row, even past its end, not the Space.
        data-orca-history-swipe-ignore={overflow.hasOverflow ? '' : undefined}
        className={cn(
          'flex min-w-0 flex-1 scroll-px-8 items-center justify-center-safe gap-1 overflow-x-auto px-0.5 py-1 scrollbar-none',
          getTabStripScrollMaskClassName(overflow)
        )}
      >
        {layout.spaces.map((space) => {
          const waits = space.id !== currentId && waiting.has(space.id)
          return (
            <div
              key={space.id}
              className={cn(
                'flex min-w-4',
                // One that waits stays in sight, clear of the fade, when its place is scrolled away.
                waits && 'sticky z-10 bg-worktree-sidebar',
                waits && (overflow.canScrollStart ? 'left-6' : 'left-0'),
                waits && (overflow.canScrollEnd ? 'right-6' : 'right-0')
              )}
            >
              <SpaceButton space={space} active={space.id === currentId} waiting={waits} />
            </div>
          )
        })}
      </div>
      {railVisible ? <SpaceFinder /> : null}
      {statusRegion}
    </nav>
  )
}

export function SpaceSwitcher(): React.JSX.Element | null {
  const spaces = useSpaces()
  return hasSpaces(spaces.layout) ? <SpaceBar {...spaces} /> : null
}
