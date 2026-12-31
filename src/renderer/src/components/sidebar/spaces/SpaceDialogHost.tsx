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
import { useTranslate } from '@/i18n/use-translate'
import { moveToSpace } from './move-to-space'
import { openSpaceDialog, useSpaceDialog, type SpaceDialogAction } from './space-dialog-state'
import { addSpace, editSpace, MAX_SPACE_NAME_LENGTH } from '@/lib/spaces/space-layout'
import { spaceName } from './space-name'
import { saveSpaces } from '@/lib/spaces/space-storage'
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
    const { keys } = action
    const moved = { keys, name: action.name ?? '', spaceId: id }
    if (moveToSpace((layout) => addSpace(layout, { id, name, emoji }, keys), moved)) {
      close()
      // Moving one project out should not take the user away from the rest.
      if (keys.length === 0) {
        showSpace(id)
      }
    }
  }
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
          {action.kind === 'new' && action.keys.length > 0
            ? t('sidebar.spaces.moveDescription', 'Create a Space and move the selection into it.')
            : t(
                'sidebar.spaces.description',
                'A Space shows only its own projects, threads, and bots in the sidebar.'
              )}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1">
        <Label htmlFor={inputId}>{t('sidebar.spaces.name', 'Space name')}</Label>
        <div className="flex items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground">
            <SpaceGlyph emoji={emoji} />
          </span>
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
      <DialogFooter
        start={
          emoji ? (
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                setEmoji(undefined)
                // This button goes away; focus left on it would fall to the dialog, where Enter saves nothing.
                document.getElementById(inputId)?.focus()
              }}
            >
              {t('sidebar.spaces.useDot', 'Use a dot')}
            </Button>
          ) : null
        }
      >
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
