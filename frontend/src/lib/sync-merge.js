// Conservative three-way-ish merge for full profile snapshots.
// Local wins for the same entity because it is the snapshot the user is actively looking at;
// remote-only entities are retained instead of being silently deleted by an offline device.

const clone = value => JSON.parse(JSON.stringify(value))

function mergeById(local, remote, idOf = item => item?.id) {
  const out = []
  const seen = new Set()
  for (const item of [...(local || []), ...(remote || [])]) {
    const id = idOf(item)
    if (id == null || seen.has(id)) continue
    seen.add(id)
    out.push(clone((local || []).find(candidate => idOf(candidate) === id) || item))
  }
  return out
}

function mergeByDate(local, remote) {
  return mergeById(local, remote, item => item?.id || item?.d)
}

/**
 * Merge a dirty local snapshot with a newer server snapshot without replacing remote-only data.
 * Routine/config conflicts intentionally remain local-wins until a user-facing conflict editor
 * exists; workouts, weigh-ins and catalogue rows are unioned by identity.
 */
export function mergeSyncStates(local, remote) {
  const left = local || {}
  const right = remote || {}
  const merged = { ...clone(right), ...clone(left) }
  merged.routines = mergeById(left.routines, right.routines)
  merged.workouts = mergeById(left.workouts, right.workouts)
  merged.bodyweight = mergeByDate(left.bodyweight, right.bodyweight)
  merged.customEx = mergeById(left.customEx, right.customEx)
  merged.extendedEx = mergeById(left.extendedEx, right.extendedEx)
  merged.gymCards = mergeById(left.gymCards, right.gymCards)
  merged.favEx = [...new Set([...(right.favEx || []), ...(left.favEx || [])])]
  merged.exWeights = { ...(right.exWeights || {}), ...(left.exWeights || {}) }
  merged.barWeights = { ...(right.barWeights || {}), ...(left.barWeights || {}) }
  merged.exNotes = { ...(right.exNotes || {}), ...(left.exNotes || {}) }
  merged._ts = Math.max(Number(left._ts) || 0, Number(right._ts) || 0)
  // active is device-local and must never be copied from the server.
  if (left.active) merged.active = clone(left.active)
  else delete merged.active
  return merged
}
