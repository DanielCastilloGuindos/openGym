import { todayISO, uid } from './format.js'

const MAX_WEEKS = 52

export function validateProgram(program) {
  if (!program || !Array.isArray(program.weeks) || !program.weeks.length || program.weeks.length > MAX_WEEKS) return false
  if (!program.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(program.startDate)) return false
  return program.weeks.every((week, i) => week.index === i + 1 && ['normal', 'deload', 'rest'].includes(week.kind))
}

export function createProgramFromWeek(S, { name, weeks = 4, startDate = todayISO(), deloadWeek = 0 } = {}) {
  const count = Math.max(1, Math.min(MAX_WEEKS, Math.round(Number(weeks)) || 1))
  const source = S.week || {}
  const program = {
    id: 'p' + uid(),
    name: String(name || 'Training programme').trim().slice(0, 80) || 'Training programme',
    startDate,
    status: 'active',
    weeks: Array.from({ length: count }, (_, i) => ({
      index: i + 1,
      kind: i + 1 === Number(deloadWeek) ? 'deload' : 'normal',
      week: JSON.parse(JSON.stringify(source))
    }))
  }
  return program
}

export function programWeekFor(S, iso) {
  const program = (S.programs || []).find(p => p.id === S.activeProgramId && p.status === 'active')
  if (!program || !validateProgram(program)) return null
  const start = new Date(program.startDate + 'T12:00:00')
  const date = new Date(iso + 'T12:00:00')
  const index = Math.floor((date - start) / 86400000 / 7) + 1
  if (index < 1 || index > program.weeks.length) return null
  return { program, ...program.weeks[index - 1], index }
}

export function completeProgram(S, id = S.activeProgramId) {
  const program = (S.programs || []).find(p => p.id === id)
  if (program) program.status = 'completed'
  if (S.activeProgramId === id) S.activeProgramId = null
}

export { MAX_WEEKS }
