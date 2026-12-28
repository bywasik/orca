import { useEffect, useRef } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { openKeyboardContextMenu } from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useIsolatedStatusAnnouncement } from '@/hooks/use-status-announcement'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { DEFAULT_SPACE_ID, hasSpaces, type Space } from './space-layout'
import { openSpaceDialog } from './space-dialog-state'
import { spaceName } from './space-name'
import { useSpaces, type SpaceSnapshot } from './space-storage'
import { slideToSpace, useHeadingSpaceId } from './space-slide'
import { SpaceGlyph } from './SpaceGlyph'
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
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (active) {
      buttonRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
  }, [active])
  const name = spaceName(space, t)
  const label = waiting
    ? t('sidebar.spaces.waiting', '{{name}}: an agent or bot needs you', { name })
    : name
  return (
    <ContextMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <ContextMenuTrigger asChild>
            <Button
              ref={buttonRef}
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={label}
              aria-current={active ? 'true' : undefined}
              className="relative min-w-4 shrink"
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
    <nav
      aria-label={t('sidebar.spaces.label', 'Spaces')}
      className="mx-2 flex items-center justify-center-safe gap-1 overflow-x-auto py-1 scrollbar-none"
    >
      {layout.spaces.map((space) => {
        const waits = space.id !== currentId && waiting.has(space.id)
        return (
          <div
            key={space.id}
            // One that waits stays at the edge when its place in the row is scrolled away.
            className={cn('flex min-w-4', waits && 'sticky inset-x-0 z-10 bg-worktree-sidebar')}
          >
            <SpaceButton space={space} active={space.id === currentId} waiting={waits} />
          </div>
        )
      })}
      {statusRegion}
    </nav>
  )
}

export function SpaceSwitcher(): React.JSX.Element | null {
  const spaces = useSpaces()
  return hasSpaces(spaces.layout) ? <SpaceBar {...spaces} /> : null
}
