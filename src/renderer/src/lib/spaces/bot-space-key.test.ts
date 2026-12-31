import { describe, expect, it } from 'vitest'
import type { Project } from '#shared/project/project-types'
import type { Repo } from '#shared/repository/repo-types'
import { spaceKeyOfBot } from './bot-space-key'

const repo = (id: string, executionHostId?: Repo['executionHostId']): Repo => ({
  id,
  path: `/home/me/${id}`,
  displayName: id,
  badgeColor: '#6366f1',
  addedAt: 1,
  ...(executionHostId ? { executionHostId } : {})
})
const project = (id: string, sourceRepoIds: string[]): Project => ({
  id,
  displayName: id,
  badgeColor: '#6366f1',
  sourceRepoIds,
  createdAt: 1,
  updatedAt: 1
})
const server = 'runtime:build-box' as const
const catalog = {
  repos: [repo('api'), repo('api-server', server)],
  projects: [project('billing', ['api', 'api-server']), project('empty', [])]
}
const keyOf = (bot: Omit<Parameters<typeof spaceKeyOfBot>[1], 'id'>): string =>
  spaceKeyOfBot(catalog, { id: 'bot-1', ...bot })

// Guards against a bot vanishing from the Space its project is in, or losing its saved one.
describe('the Space of a bot', () => {
  it('follows the copy of its project on its own computer', () => {
    expect(keyOf({ hostId: 'local', projectId: 'billing' })).toBe('project:local|api')
    expect(keyOf({ hostId: server, projectId: 'billing' })).toBe(`project:${server}|api-server`)
  })

  it.each([undefined, null, 'gone', 'empty'])('is its own without a listed project: %s', (id) => {
    expect(keyOf({ hostId: 'local', projectId: id })).toBe('bot:local/bot-1')
  })
})
