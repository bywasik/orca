import { useRef } from 'react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import type { VirtualizedScrollAnchor } from '@/lib/list-interaction/virtualized-scrolling/useVirtualizedScrollAnchor'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import type { SpaceSwipeUpdate } from '#shared/history-swipe/space-swipe'
import type { Repo } from '#shared/repository/repo-types'
import type { Worktree } from '#shared/worktree/types'
import Sidebar from '..'
import { makeWorktree } from '../worktree-card-slot-fixture-seeds'
import { openSpaceDialog } from './space-dialog-state'
import { projectSpaceKey, type SpaceLayout } from '@/lib/spaces/space-layout'
import { ACTIVE_SPACE_KEY, SPACE_LAYOUT_KEY } from '@/lib/spaces/space-storage'

const NOW = 1_796_900_000_000
const repo = (id: string, badgeColor: string): Repo => ({
  id,
  path: `/home/me/${id}`,
  displayName: id,
  badgeColor,
  addedAt: 1
})
const repos = [
  repo('recipe-box', '#6366f1'),
  repo('garden-planner', '#22c55e'),
  repo('billing-service', '#f97316'),
  repo('customer-portal', '#0ea5e9')
]
const workspace = (owner: Repo, name: string): Worktree => ({
  ...makeWorktree({ id: `${owner.id}::${owner.path}/${name}`, name, agents: [] }, NOW),
  repoId: owner.id,
  path: `${owner.path}/${name}`
})
const worktreesByRepo = {
  'recipe-box': [workspace(repos[0], 'import-photos'), workspace(repos[0], 'dark-mode')],
  'garden-planner': [workspace(repos[1], 'watering-calendar')],
  'billing-service': [workspace(repos[2], 'retry-invoices'), workspace(repos[2], 'tax-rates')],
  'customer-portal': [workspace(repos[3], 'login-redirect')]
}
const layout: SpaceLayout = {
  spaces: [
    { id: 'default', name: 'Personal', keys: [] },
    {
      id: 'work',
      name: 'Work',
      emoji: '💼',
      keys: [projectSpaceKey(repos[2]), projectSpaceKey(repos[3])]
    },
    { id: 'talks', name: 'Talks', emoji: '🎤', keys: [] }
  ]
}

let swipe: (update: SpaceSwipeUpdate) => void = () => {}

function Scene(): React.JSX.Element {
  const scrollOffsetRef = useRef(0)
  const scrollAnchorRef = useRef<VirtualizedScrollAnchor | null>(null)
  return (
    <ConfirmationDialogProvider>
      <div className="flex h-[520px]">
        <Sidebar
          worktreeScrollOffsetRef={scrollOffsetRef}
          worktreeScrollAnchorRef={scrollAnchorRef}
        />
      </div>
    </ConfirmationDialogProvider>
  )
}

const sidebar = (
  activeId: string,
  { saved = layout, interact }: { saved?: SpaceLayout | null; interact?: () => void } = {}
) =>
  defineFixture({
    width: 300,
    store: {
      repos,
      worktreesByRepo,
      groupBy: 'repo',
      sidebarOpen: true,
      startupWorktreeRefreshCompleted: true,
      sidebarWidth: 280,
      agentStatusByPaneKey: acceptedAgentStatuses([
        [
          'tab:1',
          {
            paneKey: 'tab:1',
            worktreeId: worktreesByRepo['billing-service'][0].id,
            agentType: 'claude',
            prompt: '',
            state: 'waiting',
            updatedAt: NOW,
            stateStartedAt: NOW,
            stateHistory: []
          }
        ]
      ])
    },
    setup: () => {
      openSpaceDialog(null)
      localStorage.removeItem(SPACE_LAYOUT_KEY)
      if (saved) {
        localStorage.setItem(SPACE_LAYOUT_KEY, JSON.stringify(saved))
      }
      localStorage.setItem(ACTIVE_SPACE_KEY, activeId)
      Object.assign(window.api.ui, {
        onSpaceSwipe: (callback: typeof swipe) => {
          swipe = callback
          return () => {}
        }
      })
    },
    render: () => <Scene />,
    // The rows load after the frame; a swipe before them would show an empty list.
    interact: async () => {
      await new Promise((resolve) => setTimeout(resolve, 1200))
      interact?.()
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
  })

const swipeTo = (travel: number) => () => swipe({ kind: 'move', travel })

export const withoutSpaces = sidebar('default', { saved: null })
export const firstSpace = sidebar('default')
export const secondSpace = sidebar('work')
export const emptySpace = sidebar('talks')
export const swipingToNext = sidebar('default', { interact: swipeTo(120) })
export const swipingPastFirst = sidebar('default', { interact: swipeTo(-120) })
export const newSpace = sidebar('default', {
  interact: () => openSpaceDialog({ kind: 'new', keys: [] })
})
