import { useState } from 'react'
import { toast } from 'sonner'
import { toRuntimeExecutionHostId } from '#shared/execution-host/execution-host'
import { useTranslate } from '@/i18n/use-translate'
import { claimCreatedBot } from '@/lib/spaces/claim-added-projects'
import { readSharedBotHosts } from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { useAppStore } from '@/store'

/** Accept or Decline of one request, as its invite dialog answers it. */
export function useSharedBotRequestAnswer(shareId: string): {
  answering: boolean
  answer: (accept: boolean) => Promise<void>
} {
  const t = useTranslate()
  const [answering, setAnswering] = useState(false)
  const answer = async (accept: boolean): Promise<void> => {
    setAnswering(true)
    const args = { shareId }
    const done = await (
      accept ? window.api.sharedBotHosts.accept(args) : window.api.sharedBotHosts.decline(args)
    ).catch(() => false)
    if (!done) {
      setAnswering(false)
      toast.error(t('bots.share.requestFailed', 'Couldn’t answer the request. Try again.'))
      return
    }
    const shared = accept && readSharedBotHosts().find((host) => host.shareId === shareId)
    if (shared) {
      const hostId = toRuntimeExecutionHostId(shared.environmentId)
      claimCreatedBot(useAppStore.getState(), { hostId, id: shared.botId })
    }
  }
  return { answering, answer }
}
