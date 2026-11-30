import { registerPlugin } from '@capacitor/core'
import { MOBILE, isAndroid } from './mobile.js'

let plugin = null
async function native() {
  if (!MOBILE || !(await isAndroid())) return null
  if (!plugin) plugin = registerPlugin('HealthConnect')
  return plugin
}

export async function healthConnectAvailable() {
  try { return !!(await (await native())?.isAvailable())?.available } catch { return false }
}

export async function openHealthConnectSettings() {
  try { await (await native())?.openHealthConnectSettings() } catch { /* optional integration */ }
}

export async function syncWorkoutToHealthConnect(workout, unit = 'kg') {
  const p = await native()
  if (!p || !workout?.start || !workout?.end) return null
  return p.syncWorkoutSession({
    title: workout.name || 'Strength Training',
    startTime: workout.start,
    endTime: workout.end,
    volumeKg: unit === 'lb' ? (workout.vol || 0) * 0.45359237 : (workout.vol || 0)
  })
}

export async function syncBodyWeightToHealthConnect(weight, unit = 'kg', dateISO) {
  const p = await native()
  if (!p || !(weight > 0)) return null
  const kg = unit === 'lb' ? weight * 0.45359237 : weight
  return p.syncBodyWeight({ weightKg: kg, time: dateISO ? new Date(dateISO).getTime() : Date.now() })
}
