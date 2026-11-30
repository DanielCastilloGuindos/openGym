import { describe, expect, it } from 'vitest'
import { mergeSyncStates } from './sync-merge.js'

describe('offline sync merge', () => {
  it('keeps remote-only workouts and local edits', () => {
    const merged = mergeSyncStates(
      { _ts: 20, routines: [{ id: 'local', name: 'Local' }], workouts: [{ id: 'w-local' }] },
      { _ts: 30, routines: [{ id: 'remote', name: 'Remote' }], workouts: [{ id: 'w-remote' }] }
    )
    expect(merged.routines.map(r => r.id)).toEqual(['local', 'remote'])
    expect(merged.workouts.map(w => w.id)).toEqual(['w-local', 'w-remote'])
  })

  it('uses the dirty local entity when both devices changed the same id', () => {
    const merged = mergeSyncStates(
      { routines: [{ id: 'r1', name: 'Phone edit' }] },
      { routines: [{ id: 'r1', name: 'Browser edit' }] }
    )
    expect(merged.routines).toEqual([{ id: 'r1', name: 'Phone edit' }])
  })

  it('keeps active workout local and unions catalogue rows', () => {
    const merged = mergeSyncStates(
      { active: { id: 'running' }, customEx: [{ id: 'c1' }], extendedEx: [{ id: 'ext_1' }] },
      { active: { id: 'remote-running' }, customEx: [{ id: 'c2' }], extendedEx: [{ id: 'ext_2' }] }
    )
    expect(merged.active.id).toBe('running')
    expect(merged.customEx.map(e => e.id)).toEqual(['c1', 'c2'])
    expect(merged.extendedEx.map(e => e.id)).toEqual(['ext_1', 'ext_2'])
  })
})
