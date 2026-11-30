import { useStore } from '../store/useStore.js'
import { registerExtended, standardEquivalent } from './exercises.js'
import { isExtendedExerciseId, mergeExtendedDetails, normalizeExtendedExercise } from './extended-catalog.js'

/**
 * Promote a lazily loaded row into the profile catalogue before it enters a routine or workout.
 * The full 4,880-row file remains transient; only rows the user actually chooses are synced.
 */
export function rememberExtendedExercise(exercise) {
  const normalized = normalizeExtendedExercise(exercise)
  if (!normalized || !isExtendedExerciseId(normalized.id)) return exercise
  const standard = standardEquivalent(normalized)
  if (standard) return standard
  registerExtended([normalized])
  const store = useStore.getState()
  if (!store.S.extendedEx?.some(item => item.id === normalized.id)) {
    store.update(state => {
      state.extendedEx = state.extendedEx || []
      if (!state.extendedEx.some(item => item.id === normalized.id)) state.extendedEx.push(normalized)
    })
  }
  return normalized
}

/** Persist fetched instructions/tips on the selected row so detail sheets work offline later. */
export function rememberExtendedDetails(id, details) {
  const current = useStore.getState().S.extendedEx?.find(item => item.id === id)
  const next = mergeExtendedDetails(current, details)
  if (!next) return null
  registerExtended([next])
  useStore.getState().update(state => {
    state.extendedEx = state.extendedEx || []
    const index = state.extendedEx.findIndex(item => item.id === id)
    if (index >= 0) state.extendedEx[index] = next
    else state.extendedEx.push(next)
  })
  return next
}
