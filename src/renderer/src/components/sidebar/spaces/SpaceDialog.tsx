import { Suspense, useId, useState } from 'react'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useFieldError, useSubmitAttempt } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { openSpaceDialog, useSpaceDialog, type SpaceDialogAction } from './space-dialog-state'
import { addSpace, editSpace, MAX_SPACE_NAME_LENGTH } from './space-layout'
import { spaceName } from './space-name'
import { saveSpaces } from './space-storage'
import { showSpace } from './space-switching'
import { SpaceGlyph } from './SpaceGlyph'

const EmojiPicker = lazyWithRetry(
  () =>
    import('../../settings/repository/identity/RepositoryIconEmojiPicker').then((module) => ({
      default: module.RepositoryIconEmojiPicker
    })),
  { reloadKey: 'repo-icon-emoji-picker' }
)

const close = (): void => openSpaceDialog(null)

const selectText = (input: HTMLInputElement | null): void => input?.select()

function SpaceForm({ action, open }: { action: SpaceDialogAction; open: boolean }) {
  const t = useTranslate()
  const space = action.kind === 'edit' ? action.space : null
  const [name, setName] = useState(space ? spaceName(space, t) : '')
  const [emoji, setEmoji] = useState(space?.emoji)
  const inputId = useId()
  const [attempted, setAttempted] = useSubmitAttempt()
  const nameError = useFieldError(attempted && !name.trim())
  const submit = (): void => {
    setAttempted(true)
    // A second click lands here while the dialog closes and would add the Space twice.
    if (!open || !name.trim()) {
      return
    }
    if (action.kind === 'edit') {
      if (saveSpaces((layout) => editSpace(layout, action.space.id, { name, emoji }))) {
        close()
      }
      return
    }
    const id = createNonSecureContextUuid()
    if (saveSpaces((layout) => addSpace(layout, { id, name, emoji }, action.keys))) {
      close()
      // Moving one project out should not take the user away from the rest.
      if (action.keys.length === 0) {
        showSpace(id)
      }
    }
  }
  const clearEmoji = t('sidebar.spaces.clearEmoji', 'Use a dot instead of an emoji')
  return (
    <form
      className="grid min-w-0 grid-cols-1 gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {space ? t('sidebar.spaces.edit', 'Edit Space') : t('sidebar.spaces.new', 'New Space')}
        </DialogTitle>
        <DialogDescription>
          {t(
            'sidebar.spaces.description',
            'A Space shows only its own projects and threads in the sidebar.'
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1">
        <Label htmlFor={inputId}>{t('sidebar.spaces.name', 'Space name')}</Label>
        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={!emoji}
                aria-label={clearEmoji}
                onClick={() => setEmoji(undefined)}
              >
                <SpaceGlyph emoji={emoji} />
              </Button>
            </TooltipTrigger>
            <TooltipContent sideOffset={4}>{clearEmoji}</TooltipContent>
          </Tooltip>
          <Input
            autoFocus
            ref={selectText}
            id={inputId}
            {...nameError.props}
            value={name}
            maxLength={MAX_SPACE_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {nameError.hint}
      </div>
      <div
        className="-mr-5 h-[248px]"
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            event.target instanceof HTMLInputElement &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault()
          }
        }}
      >
        <Suspense fallback={null}>
          <EmojiPicker
            compact
            roomyHeight={248}
            selectedEmoji={emoji ?? ''}
            onSetIcon={(icon) => {
              if (icon?.type === 'emoji') {
                setEmoji(icon.emoji)
              }
            }}
          />
        </Suspense>
      </div>
      <DialogFooter>
        <Button variant="ghost" type="button" onClick={close}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit">
          {space ? t('common.save', 'Save') : t('sidebar.spaces.create', 'Create Space')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function SpaceDialogHost(): React.JSX.Element | null {
  const action = useSpaceDialog()
  // Kept through the closing animation, which would otherwise play on an empty dialog.
  const [shown, setShown] = useState(action)
  if (action && action !== shown) {
    setShown(action)
  }
  return shown ? (
    <Dialog open={action !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent size="confirm" scrollable>
        <SpaceForm key={shown.kind} action={shown} open={action !== null} />
      </DialogContent>
    </Dialog>
  ) : null
}
