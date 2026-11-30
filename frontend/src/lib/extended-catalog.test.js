import { describe, expect, it } from 'vitest'
import { allExercises, EXIDX, exOr, isBodyweightEq, isCardio, registerExtended, standardEquivalent } from './exercises.js'
import { mergeExtendedDetails, normalizeExtendedExercise } from './extended-catalog.js'

const ROW = {
  id: 'ext_test_catalog',
  slug: 'test-walking-lunge--abc',
  n: 'Test walking lunge',
  bp: 'quadriceps',
  eq: 'body weight',
  img: 'https://example.test/lunge.jpg',
  video: 'https://example.test/lunge.mp4',
}

describe('extended exercise catalogue', () => {
  it('normalises Lyfta body-part vocabulary without losing the source category', () => {
    expect(normalizeExtendedExercise(ROW)).toMatchObject({
      id: ROW.id,
      slug: ROW.slug,
      sourceBp: 'quadriceps',
      bp: 'upper legs',
      primaries: ['quadriceps'],
      source: 'lyfta',
    })
  })

  it('merges fetched instructions into the persisted exercise shape', () => {
    expect(mergeExtendedDetails(ROW, { st: ['Step one'], tips: ['Keep control'], overview: 'A guide' }))
      .toMatchObject({ st: ['Step one'], tips: ['Keep control'], overview: 'A guide' })
  })

  it('resolves a selected extended row through the same id index as built-ins', () => {
    const cardio = { ...ROW, id: 'ext_test_cardio', n: 'Test treadmill', bp: 'cardio', eq: 'body weight' }
    registerExtended([ROW, cardio])

    expect(EXIDX[ROW.id]).toMatchObject({ bp: 'upper legs', sourceBp: 'quadriceps' })
    expect(exOr(ROW.id)).toBe(EXIDX[ROW.id])
    expect(isBodyweightEq(ROW.id)).toBe(true)
    expect(isCardio(cardio.id)).toBe(true)
    expect(allExercises({ customEx: [] }).some(ex => ex.id === ROW.id)).toBe(true)
  })

  it('maps an exact duplicate name to the standard catalogue while preserving variants', () => {
    expect(standardEquivalent({ n: 'Barbell Curl' })?.id).toBe('0031')
    expect(standardEquivalent({ n: 'Barbell Curl — Lyfta variant' })).toBeNull()
  })
})
