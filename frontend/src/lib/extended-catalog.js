// The extended catalogue is a browser-loaded, optional catalogue.  It deliberately stays out of
// the initial bundle: most profiles never need all 4,741 rows, and selected rows are persisted in
// the profile so a routine remains readable offline after it has been chosen once.

export const EXTENDED_ID_PREFIX = 'ext_'

// Small, generated-at-review-time vocabulary used by Settings before the lazy catalogue is
// opened.  Keeping the list here avoids importing the 1.2 MB JSON into the initial bundle.
export const EXTENDED_EQUIPMENT = [
  'assisted', 'band', 'barbell', 'battling rope', 'body weight', 'bosu ball', 'cable',
  'dumbbell', 'ez barbell', 'hammer', 'kettlebell', 'leverage machine', 'medicine ball',
  'olympic barbell', 'power sled', 'resistance band', 'roll', 'rollball', 'rope',
  'sled machine', 'smith machine', 'stability ball', 'stick', 'suspension', 'trap bar',
  'vibrate plate', 'weighted', 'wheel roller',
]

const BODY_PARTS = {
  biceps: 'upper arms',
  triceps: 'upper arms',
  quadriceps: 'upper legs',
  hamstrings: 'upper legs',
  calves: 'lower legs',
  forearms: 'lower arms',
  thighs: 'upper legs',
  hips: 'upper legs',
  'full body': 'full body',
  plyometrics: 'full body',
  stretching: 'full body',
  yoga: 'full body',
  weightlifting: 'full body',
}

const BODY_PART_MUSCLE = {
  biceps: 'biceps',
  triceps: 'triceps',
  quadriceps: 'quadriceps',
  hamstrings: 'hamstrings',
  calves: 'calves',
  forearms: 'forearms',
}

export const isExtendedExerciseId = id => typeof id === 'string' && id.startsWith(EXTENDED_ID_PREFIX)

/**
 * Convert one generated Lyfta row to the shape the rest of openGym already understands.
 * `sourceBp` is kept for the extended picker; `bp` is canonical so old body maps and filters
 * do not have to learn twenty new spellings.
 */
export function normalizeExtendedExercise(raw) {
  if (!raw || typeof raw !== 'object') return null
  const sourceBp = String(raw.sourceBp || raw.bp || 'full body').trim().toLowerCase()
  const bp = BODY_PARTS[sourceBp] || sourceBp
  const muscle = BODY_PART_MUSCLE[sourceBp]
  const id = String(raw.id || '').trim()
  if (!isExtendedExerciseId(id) || !String(raw.n || '').trim()) return null

  const primary = Array.isArray(raw.primaries) && raw.primaries.length
    ? raw.primaries
    : muscle ? [muscle] : []
  const secondary = Array.isArray(raw.secondaries) ? raw.secondaries : []
  return {
    ...raw,
    id,
    n: String(raw.n).trim(),
    nameEn: String(raw.nameEn || raw.n).trim(),
    sourceBp,
    bp,
    ...(primary.length ? { primaries: [...new Set(primary)] } : {}),
    ...(secondary.length ? { secondaries: [...new Set(secondary)] } : {}),
    ...(muscle && !raw.tg ? { tg: muscle } : {}),
    ...(muscle && !raw.muscleGroups ? { muscleGroups: [muscle] } : {}),
    ...(sourceBp === 'cardio' && !raw.mode ? { mode: 'cardio' } : {}),
    source: raw.source || 'lyfta',
  }
}

export function mergeExtendedDetails(exercise, details) {
  if (!exercise || !details || typeof details !== 'object') return normalizeExtendedExercise(exercise)
  return normalizeExtendedExercise({ ...exercise, ...details })
}

let extendedPromise = null
let extendedCatalog = null
let extendedDetails = null

/** Load the complete optional catalogue once, with a retry after a failed request. */
export async function getExtendedCatalog() {
  if (extendedCatalog) return extendedCatalog
  if (!extendedPromise) {
    extendedPromise = fetch('/exercises_extended_catalog.json')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then(data => {
        const rows = Array.isArray(data) ? data.map(normalizeExtendedExercise).filter(Boolean) : []
        extendedCatalog = rows
        return rows
      })
      .catch(err => {
        console.error('Failed to load extended catalogue:', err)
        extendedPromise = null
        return []
      })
  }
  return extendedPromise
}

/** Load instructions and tips for one extended exercise on demand. */
export async function getExtendedDetails(id) {
  if (!isExtendedExerciseId(id)) return null
  if (extendedDetails && extendedDetails[id]) return extendedDetails[id]
  try {
    if (!extendedDetails) {
      const res = await fetch('/exercises_extended_details.json')
      if (!res.ok) return null
      extendedDetails = await res.json()
    }
    return extendedDetails?.[id] || null
  } catch (err) {
    console.error('Failed to load extended exercise details:', err)
    return null
  }
}

// Test/support hook: each test starts with a fresh loader without touching browser storage.
export function resetExtendedCatalogCache() {
  extendedPromise = null
  extendedCatalog = null
  extendedDetails = null
}
