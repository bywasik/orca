import { useEffect, useRef, useState } from 'react'
import { Check, GalleryHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { offerSpaceFinder, useSpaceRowCrowded } from './space-finder'
import { hasSpaces } from './space-layout'
import { spaceName } from './space-name'
import { slideToSpace, useHeadingSpaceId } from './space-slide'
import { useSpaces } from './space-storage'
import { SpaceGlyph } from './SpaceGlyph'
import { useWaitingSpaces } from './use-waiting-spaces'

/** The list of every Space, with a button for it once the row is too long to show them all. */
export function SpaceFinder(): React.JSX.Element | null {
  const { layout } = useSpaces()
  return hasSpaces(layout) ? <SpaceFindPopover /> : null
}

function SpaceFindPopover(): React.JSX.Element {
  const t = useTranslate()
  const crowded = useSpaceRowCrowded()
  const [open, setOpen] = useState(false)
  useEffect(() => offerSpaceFinder(() => setOpen(true)), [])
  const label = t('sidebar.spaces.all', 'All Spaces')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {crowded ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost-muted" size="icon-xs" aria-label={label}>
                <GalleryHorizontal className="size-3.5" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {label}
          </TooltipContent>
        </Tooltip>
      ) : (
        <PopoverAnchor className="absolute h-6" />
      )}
      <SpaceFindContent onClose={() => setOpen(false)} />
    </Popover>
  )
}

function SpaceFindContent({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { layout, active } = useSpaces()
  const currentId = useHeadingSpaceId() ?? active.id
  const waiting = useWaitingSpaces(layout)
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const returnFocusRef = useRef<Element | null>(null)
  const search = t('sidebar.spaces.search', 'Search Spaces')
  const needle = query.trim().toLowerCase()
  const shown = layout.spaces.filter((space) => spaceName(space, t).toLowerCase().includes(needle))
  return (
    <PopoverContent
      side="top"
      align="end"
      collisionPadding={8}
      className="w-64"
      onOpenAutoFocus={() => {
        returnFocusRef.current = document.activeElement
      }}
      onPointerDownOutside={() => {
        returnFocusRef.current = null
      }}
      onCloseAutoFocus={(event) => {
        // The workspace that opens takes the focus itself, so only a cancelled search gives it back.
        event.preventDefault()
        if (returnFocusRef.current instanceof HTMLElement) {
          returnFocusRef.current.focus()
        }
      }}
    >
      <Command shouldFilter={false} defaultValue={currentId} label={search}>
        <CommandInput value={query} onValueChange={setQuery} placeholder={search} />
        <CommandList>
          <CommandEmpty>{t('sidebar.spaces.noMatch', 'No matching Spaces')}</CommandEmpty>
          {shown.map((space) => (
            <CommandItem
              key={space.id}
              value={space.id}
              selection="palette"
              onSelect={() => {
                if (space.id !== currentId) {
                  returnFocusRef.current = null
                  slideToSpace(space.id)
                }
                onClose()
              }}
            >
              <SpaceGlyph emoji={space.emoji} />
              <span className="min-w-0 flex-1 truncate">{spaceName(space, t)}</span>
              {space.id === currentId ? <Check aria-hidden className="size-3.5" /> : null}
              {space.id !== currentId && waiting.has(space.id) ? (
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <span aria-hidden className="size-1.5 rounded-full bg-agent-question" />
                  {t('sidebar.spaces.needsYou', 'Needs you')}
                </span>
              ) : null}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    </PopoverContent>
  )
}
