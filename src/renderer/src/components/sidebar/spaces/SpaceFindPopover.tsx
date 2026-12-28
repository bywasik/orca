import { useRef, useState } from 'react'
import { Check, Ellipsis } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { SpaceLayout } from './space-layout'
import { spaceName } from './space-name'
import { slideToSpace } from './space-slide'
import { SpaceGlyph } from './SpaceGlyph'

/** Opens the list of every Space, for a row too long to show them all. */
export function SpaceFindButton(): React.JSX.Element {
  const t = useTranslate()
  const label = t('sidebar.spaces.all', 'All Spaces')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost-muted" size="icon-xs" aria-label={label}>
            <Ellipsis />
          </Button>
        </PopoverTrigger>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function SpaceFindContent({
  layout,
  currentId,
  waiting,
  onClose
}: {
  layout: SpaceLayout
  currentId: string
  waiting: ReadonlySet<string>
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const returnFocusRef = useRef<Element | null>(null)
  const search = t('sidebar.spaces.search', 'Search Spaces')
  const needle = query.trim().toLowerCase()
  const shown = layout.spaces.filter((space) => spaceName(space, t).toLowerCase().includes(needle))
  return (
    <PopoverContent
      side="top"
      align="start"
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
