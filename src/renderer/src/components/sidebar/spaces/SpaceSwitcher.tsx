import { useEffect, useEffectEvent, useRef } from 'react'
import { openKeyboardContextMenu } from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { selectAppRailVisible } from '@/components/app-rail/app-rail-layout'
import { useCreateRowScroller } from '@/components/tab-bar/create-menu/use-create-row-scroller'
import { getTabStripScrollMaskClassName } from '@/components/tab-bar/strip/tab-strip-scroll-metrics'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useIsolatedStatusAnnouncement } from '@/hooks/use-status-announcement'
import { motionSafeScrollBehavior } from '@/hooks/theme/usePrefersReducedMotion'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { hasSpaces, type Space } from '@/lib/spaces/space-layout'
import { spaceName } from './space-name'
import { useSpaces, type SpaceSnapshot } from '@/lib/spaces/space-storage'
import { setSpaceRowCrowded } from './space-finder'
import { slideToSpace, useHeadingSpaceId } from './space-slide'
import { SpaceContextMenu } from './SpaceContextMenu'
import { SpaceGlyph } from './SpaceGlyph'
import { SpaceFinder } from './SpaceFinder'
import { useWaitingSpaces } from './use-waiting-spaces'

/** In a long row, icons further than this from the current one step back. */
const NEAR_ICONS = 2

// Where a pinned icon sits: clear of the fade and in step with the row, so it covers a neighbour whole, never in part.
// The row rests with its current icon in the middle, or against one of its ends.
const PINNED_MIDDLE = {
  start: 'left-[calc(1.5rem+mod(50%-2.25rem,1.75rem))]',
  end: 'right-[calc(1.5rem+mod(50%-2.25rem,1.75rem))]'
}
const PINNED_AT_END = {
  start: 'left-[calc(1.5rem+mod(100%-3rem,1.75rem))]',
  end: 'right-[calc(1.5rem+mod(100%-3rem,1.75rem))]'
}

function centerIcon(row: HTMLElement | null, index: number): void {
  const icon = row?.children.item(index)?.getBoundingClientRect()
  if (row && icon) {
    const box = row.getBoundingClientRect()
    row.scrollBy({
      left: icon.left + icon.width / 2 - (box.left + box.width / 2),
      behavior: motionSafeScrollBehavior()
    })
  }
}

function SpaceButton({
  space,
  active,
  far,
  waiting
}: {
  space: Space
  active: boolean
  far: boolean
  waiting: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const name = spaceName(space, t)
  const label = waiting
    ? t('sidebar.spaces.waiting', '{{name}}: an agent or bot needs you', { name })
    : name
  return (
    <Tooltip>
      <SpaceContextMenu space={space}>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'relative flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-[color,background-color,opacity] after:absolute after:inset-y-0 after:-inset-x-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
              active
                ? 'bg-worktree-sidebar-foreground/10'
                : 'hover:bg-worktree-sidebar-foreground/6 hover:text-foreground',
              far && 'opacity-40 group-hover/spaces:opacity-100 focus-visible:opacity-100'
            )}
            onClick={() => slideToSpace(space.id)}
            onKeyDown={openKeyboardContextMenu}
          >
            <SpaceGlyph
              emoji={space.emoji}
              className={cn(
                active
                  ? 'text-foreground'
                  : space.emoji &&
                      'opacity-70 brightness-60 grayscale dark:opacity-75 dark:brightness-150'
              )}
            />
            {waiting ? (
              <span
                aria-hidden
                className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-agent-question"
              />
            ) : null}
          </button>
        </TooltipTrigger>
      </SpaceContextMenu>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function SpaceBar({ layout, active, peeking }: SpaceSnapshot): React.JSX.Element {
  const t = useTranslate()
  const waiting = useWaitingSpaces(layout)
  const currentId = useHeadingSpaceId() ?? active.id
  const { attachScroller, overflow, revealIcon, scroller, scrollerRef } = useCreateRowScroller()
  const pinned = overflow.canScrollStart && overflow.canScrollEnd ? PINNED_MIDDLE : PINNED_AT_END
  const currentIndex = layout.spaces.findIndex((space) => space.id === currentId)
  const reveal = useEffectEvent((index: number) => {
    // Icons stay put under the pointer, so a second click lands where it was aimed.
    if (scrollerRef.current?.matches(':hover')) {
      revealIcon(index)
    } else {
      centerIcon(scrollerRef.current, index)
    }
  })
  useEffect(() => {
    if (peeking || !scroller) {
      return
    }
    // It reports once at the start too, so this covers a new Space and a new sidebar width.
    const observer = new ResizeObserver(() => reveal(currentIndex))
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [currentIndex, peeking, scroller])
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
        onPointerLeave={() => centerIcon(scrollerRef.current, currentIndex)}
        // A swipe over a row that scrolls moves the row, even past its end, not the Space.
        data-orca-history-swipe-ignore={overflow.hasOverflow ? '' : undefined}
        className={cn(
          'group/spaces flex min-w-0 flex-1 scroll-px-8 items-center justify-center-safe gap-1 overflow-x-auto px-0.5 py-1 scrollbar-none',
          getTabStripScrollMaskClassName(overflow)
        )}
      >
        {layout.spaces.map((space, index) => {
          const waits = space.id !== currentId && waiting.has(space.id)
          return (
            <div
              key={space.id}
              className={cn(
                'flex shrink-0',
                // One that waits stays in sight, clear of the fade, when its place is scrolled away.
                waits && 'sticky z-10 bg-worktree-sidebar',
                waits && (overflow.canScrollStart ? pinned.start : 'left-0'),
                waits && (overflow.canScrollEnd ? pinned.end : 'right-0')
              )}
            >
              <SpaceButton
                space={space}
                active={space.id === currentId}
                far={overflow.hasOverflow && !waits && Math.abs(index - currentIndex) > NEAR_ICONS}
                waiting={waits}
              />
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
