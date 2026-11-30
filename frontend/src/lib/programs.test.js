import { describe, expect, it } from 'vitest'
import { createProgramFromWeek, programWeekFor, validateProgram } from './programs.js'

const state = { week: { 1: ['r1'], 3: ['r2'] }, routines: [{ id: 'r1' }, { id: 'r2' }], programs: [], activeProgramId: null }

describe('multi-week programmes', () => {
  it('creates a bounded programme from the legacy weekly plan', () => {
    const p = createProgramFromWeek(state, { name: 'Block', weeks: 4, startDate: '2026-12-01', deloadWeek: 4 })
    expect(validateProgram(p)).toBe(true)
    expect(p.weeks).toHaveLength(4)
    expect(p.weeks[3].kind).toBe('deload')
    expect(p.weeks[0].week).toEqual(state.week)
  })

  it('resolves the active programme week and leaves dates outside it on legacy scheduling', () => {
    const p = createProgramFromWeek(state, { weeks: 2, startDate: '2026-12-01' })
    const S = { ...state, programs: [p], activeProgramId: p.id }
    expect(programWeekFor(S, '2026-12-02').index).toBe(1)
    expect(programWeekFor(S, '2026-12-10').index).toBe(2)
    expect(programWeekFor(S, '2026-12-20')).toBeNull()
  })
})
