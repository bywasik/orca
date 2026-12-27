import { describe, expect, it } from 'vitest'
import {
  addSpace,
  claimingSpaceId,
  EMPTY_SPACE_LAYOUT,
  groupSpaceKey,
  moveKeysToSpace,
  readSpaceLayout,
  removeSpace,
  spaceIdOfKey
} from './space-layout'

const work = addSpace(EMPTY_SPACE_LAYOUT, { id: 'work', name: 'Work' }, ['project:local|api'])

// Each case guards against losing the user's saved Space assignments.
describe('space layout', () => {
  it('returns members of a removed Space to the default one', () => {
    expect(spaceIdOfKey(removeSpace(work, 'work'), 'project:local|api')).toBe('default')
  })

  it('never removes the default Space', () => {
    expect(removeSpace(work, 'default')).toBe(work)
  })

  it('keeps a member in exactly one Space when it moves', () => {
    const both = addSpace(work, { id: 'home', name: 'Home' })
    const moved = moveKeysToSpace(both, ['project:local|api'], 'home')
    expect(moved.spaces.map((space) => space.keys)).toEqual([[], [], ['project:local|api']])
  })

  it('remembers a nested group moved out of its parent and into the default Space', () => {
    const keys = [groupSpaceKey('local', 'parent'), groupSpaceKey('local', 'child')]
    const moved = moveKeysToSpace(moveKeysToSpace(work, keys, 'work'), [keys[1]], 'default')
    expect(keys.map((key) => claimingSpaceId(moved, key))).toEqual(['work', 'default'])
  })

  it('leaves a member where it is when the target Space is gone', () => {
    expect(moveKeysToSpace(work, ['project:local|api'], 'gone')).toBe(work)
  })

  it('survives a save and reload', () => {
    expect(readSpaceLayout(JSON.stringify(work)).spaces).toEqual([
      { id: 'default', name: '', keys: [] },
      { id: 'work', name: 'Work', keys: ['project:local|api'] }
    ])
  })

  it.each([
    ['{', SyntaxError],
    ['[]', 'Unreadable Spaces layout'],
    ['{"spaces":[]}', 'Missing default Space'],
    ['{"spaces":[{"id":"work"}]}', 'Unreadable Space']
  ])('refuses a damaged layout instead of reading it as empty: %s', (raw, error) => {
    expect(() => readSpaceLayout(raw)).toThrow(error)
  })
})
