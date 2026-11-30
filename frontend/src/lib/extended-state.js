import { useStore } from '../store/useStore.js'
import { registerExtended } from './exercises.js'
import { isExtendedExerciseId, normalizeExtendedExercise } from './extended-catalog.js'

/**
 * Promote a lazily loaded row into the profile catalogue before it enters a routine or workout.
 * The full 4,741-row file remains transient; only rows the user actually chooses are synced.
 */
export function rememberExtendedExercise(exercise) {
  const normalized = normalizeExtendedExercise(exercise)
  if (!normalized || !isExtendedExerciseId(normalized.id)) return exercise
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
