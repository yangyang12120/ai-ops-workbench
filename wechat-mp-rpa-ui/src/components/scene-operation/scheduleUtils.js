const DEFAULT_RULES = {
  maxContinuousEarlyLate: 1,
  maxContinuousRestDays: 2,
  maxSameShiftTypePerWeek: 2,
}

function normalizeText(value) {
  return String(value || '').trim()
}

function staffKeyFromShift(shift = {}) {
  return normalizeText(shift.staffId) || normalizeText(shift.staffName) || normalizeText(shift.staff)
}

function staffNameFromShift(shift = {}, staffMap = new Map()) {
  const key = staffKeyFromShift(shift)
  return staffMap.get(key)?.name || normalizeText(shift.staffName) || normalizeText(shift.staff) || key || '未命名成员'
}

function severityForCount(count, limit) {
  return count > limit + 1 ? 'danger' : 'warning'
}

function createWarning({ staffId, staffName, rule, message, severity = 'warning', date = '', count = 0 }) {
  return {
    id: `schedule-warning-${rule}-${staffId || staffName}-${date || count}`,
    type: rule,
    rule,
    staffId,
    staffName,
    date,
    count,
    severity,
    message,
  }
}

function buildStaffMap(staffList = []) {
  const map = new Map()
  for (const person of Array.isArray(staffList) ? staffList : []) {
    const id = normalizeText(person?.id)
    const name = normalizeText(person?.name)
    const record = {
      id,
      name,
      status: normalizeText(person?.status),
      position: normalizeText(person?.position || person?.department),
    }
    if (id) map.set(id, record)
    if (name) map.set(name, record)
  }
  return map
}

function getAssignedShiftTypes(day = {}) {
  const result = new Map()
  for (const shift of Array.isArray(day.shifts) ? day.shifts : []) {
    const key = staffKeyFromShift(shift)
    if (!key) continue
    if (!result.has(key)) result.set(key, [])
    result.get(key).push(normalizeText(shift.shiftType) || 'custom')
  }
  return result
}

function collectAssignedStaff(scheduleDays = []) {
  const set = new Set()
  for (const day of Array.isArray(scheduleDays) ? scheduleDays : []) {
    for (const shift of Array.isArray(day.shifts) ? day.shifts : []) {
      const key = staffKeyFromShift(shift)
      if (key) set.add(key)
    }
  }
  return set
}

function addContinuousEarlyLateWarnings(warnings, days, staffMap, rules) {
  const streaks = new Map()
  for (const day of days) {
    const assigned = getAssignedShiftTypes(day)
    const activeKeys = new Set()
    for (const [staffId, types] of assigned.entries()) {
      if (!types.includes('earlyLate')) continue
      activeKeys.add(staffId)
      const nextCount = (streaks.get(staffId) || 0) + 1
      streaks.set(staffId, nextCount)
      if (nextCount >= rules.maxContinuousEarlyLate + 1) {
        const staffName = staffMap.get(staffId)?.name || staffId
        warnings.push(createWarning({
          staffId,
          staffName,
          rule: 'continuousEarlyLate',
          date: normalizeText(day.date),
          count: nextCount,
          severity: severityForCount(nextCount, rules.maxContinuousEarlyLate),
          message: `${staffName} 已连续 ${nextCount} 天早晚班，建议换人或安排休息。`,
        }))
      }
    }
    for (const staffId of [...streaks.keys()]) {
      if (!activeKeys.has(staffId)) streaks.set(staffId, 0)
    }
  }
}

function addContinuousRestWarnings(warnings, days, staffMap, staffKeys, rules) {
  const restStreaks = new Map([...staffKeys].map((key) => [key, 0]))
  for (const day of days) {
    const assignedKeys = new Set(getAssignedShiftTypes(day).keys())
    for (const staffId of staffKeys) {
      const nextCount = assignedKeys.has(staffId) ? 0 : (restStreaks.get(staffId) || 0) + 1
      restStreaks.set(staffId, nextCount)
      if (nextCount >= rules.maxContinuousRestDays + 1) {
        const staffName = staffMap.get(staffId)?.name || staffId
        warnings.push(createWarning({
          staffId,
          staffName,
          rule: 'continuousRestDays',
          date: normalizeText(day.date),
          count: nextCount,
          severity: severityForCount(nextCount, rules.maxContinuousRestDays),
          message: `${staffName} 已连续 ${nextCount} 天未排班，请确认是否为计划休息或漏排。`,
        }))
      }
    }
  }
}

function addSameShiftTypeWarnings(warnings, days, staffMap, rules) {
  const counts = new Map()
  for (const day of days) {
    for (const [staffId, types] of getAssignedShiftTypes(day).entries()) {
      for (const type of types) {
        const key = `${staffId}::${type}`
        counts.set(key, (counts.get(key) || 0) + 1)
      }
    }
  }
  for (const [key, count] of counts.entries()) {
    if (count < rules.maxSameShiftTypePerWeek + 1) continue
    const [staffId, shiftType] = key.split('::')
    const staffName = staffMap.get(staffId)?.name || staffId
    warnings.push(createWarning({
      staffId,
      staffName,
      rule: 'sameShiftTypePerWeek',
      count,
      severity: severityForCount(count, rules.maxSameShiftTypePerWeek),
      message: `${staffName} 本周 ${shiftTypeLabel(shiftType)} 已排 ${count} 次，建议平衡班次类型。`,
    }))
  }
}

export function shiftTypeLabel(value) {
  const map = {
    earlyLate: '早晚班',
    day: '白班',
    custom: '自定义班',
  }
  return map[value] || value || '班次'
}

export function validateSchedule(scheduleDays = [], staffList = [], options = {}) {
  const rules = { ...DEFAULT_RULES, ...(options.rules || {}) }
  const days = Array.isArray(scheduleDays) ? scheduleDays : []
  const staffMap = buildStaffMap(staffList)
  const staffKeys = collectAssignedStaff(days)
  const warnings = []

  addContinuousEarlyLateWarnings(warnings, days, staffMap, rules)
  addContinuousRestWarnings(warnings, days, staffMap, staffKeys, rules)
  addSameShiftTypeWarnings(warnings, days, staffMap, rules)

  const unique = new Map()
  for (const warning of warnings) {
    unique.set(`${warning.rule}-${warning.staffId}-${warning.date}-${warning.count}`, warning)
  }
  return [...unique.values()]
}

function getWeeklyWorkload(days = []) {
  const map = new Map()
  for (const day of Array.isArray(days) ? days : []) {
    for (const shift of Array.isArray(day.shifts) ? day.shifts : []) {
      const key = staffKeyFromShift(shift)
      if (!key) continue
      map.set(key, (map.get(key) || 0) + 1)
    }
  }
  return map
}

function getStaffKeysOnDay(day = {}) {
  const set = new Set()
  for (const shift of Array.isArray(day.shifts) ? day.shifts : []) {
    const key = staffKeyFromShift(shift)
    if (key) set.add(key)
  }
  return set
}

function staffTags(person = {}) {
  return Array.isArray(person.tags)
    ? person.tags.map((tag) => normalizeText(tag)).filter(Boolean)
    : []
}

function shiftPreferenceScore(person = {}, shiftType = '') {
  const tags = staffTags(person)
  if (!tags.length) return 0
  if (shiftType === 'earlyLate') {
    return tags.some((tag) => tag.includes('早班') || tag.includes('夜班')) ? 2 : 0
  }
  if (shiftType === 'day') {
    return tags.some((tag) => tag.includes('白班') || tag.includes('早班')) ? 2 : 0
  }
  return 0
}

function pickReplacement(targetKey, day, staffList, workload, shiftType = '') {
  const occupied = getStaffKeysOnDay(day)
  const candidates = []
  for (const person of Array.isArray(staffList) ? staffList : []) {
    const id = normalizeText(person?.id)
    const name = normalizeText(person?.name)
    const key = id || name
    if (!key || key === targetKey) continue
    if (occupied.has(key) || (id && occupied.has(id)) || (name && occupied.has(name))) continue
    const status = normalizeText(person?.status)
    if (status === 'leave' || status === 'inactive' || status === 'offline') continue
    candidates.push({
      id,
      name,
      role: normalizeText(person?.position || person?.department),
      load: workload.get(id) ?? workload.get(name) ?? 0,
      preference: shiftPreferenceScore(person, shiftType),
    })
  }
  if (!candidates.length) return null
  candidates.sort((a, b) => (b.preference - a.preference) || (a.load - b.load) || a.name.localeCompare(b.name))
  return candidates[0]
}

export function suggestRepair(warning, scheduleDays = [], staffList = []) {
  if (!warning) return null
  const days = Array.isArray(scheduleDays) ? scheduleDays : []
  const targetKey = normalizeText(warning.staffId) || normalizeText(warning.staffName)
  if (!days.length || !targetKey) return null

  const matchByType = (preferredType) => {
    for (let di = days.length - 1; di >= 0; di -= 1) {
      const day = days[di]
      if (warning.date && normalizeText(day.date) !== normalizeText(warning.date)) continue
      const shifts = Array.isArray(day.shifts) ? day.shifts : []
      for (let si = 0; si < shifts.length; si += 1) {
        const shift = shifts[si]
        if (staffKeyFromShift(shift) !== targetKey) continue
        const type = normalizeText(shift.shiftType) || 'custom'
        if (preferredType && type !== preferredType) continue
        return { dayIndex: di, shiftIndex: si, shiftType: type }
      }
    }
    return null
  }

  let hit = null
  if (warning.rule === 'continuousEarlyLate') {
    hit = matchByType('earlyLate') || matchByType(null)
  } else if (warning.rule === 'sameShiftTypePerWeek') {
    hit = matchByType(null)
  }
  if (!hit) return null

  const workload = getWeeklyWorkload(days)
  const pick = pickReplacement(targetKey, days[hit.dayIndex], staffList, workload, hit.shiftType)
  if (!pick) return null

  const day = days[hit.dayIndex]
  const dayLabel = day.dayName || day.date || `第 ${hit.dayIndex + 1} 天`
  const typeLabel = shiftTypeLabel(hit.shiftType)
  const preferenceText = pick.preference ? '，标签匹配' : ''

  return {
    action: 'swap',
    warningId: warning.id,
    dayIndex: hit.dayIndex,
    shiftIndex: hit.shiftIndex,
    from: {
      staffId: warning.staffId || '',
      staffName: warning.staffName || '',
    },
    to: {
      staffId: pick.id,
      staffName: pick.name,
      role: pick.role,
    },
    summary: `改派 ${pick.name}`,
    detail: `${dayLabel} ${typeLabel} 建议改派给 ${pick.name}，本周已排 ${pick.load} 次${preferenceText}`,
  }
}

export function scheduleWarningsToTasks(warnings = [], schedule = {}) {
  return (Array.isArray(warnings) ? warnings : [])
    .filter((warning) => warning.severity === 'danger' || warning.severity === 'warning')
    .map((warning) => ({
      externalId: `schedule-warning-${schedule.id || schedule.weekStart || 'draft'}-${warning.rule}-${warning.staffId || warning.staffName}-${warning.date || warning.count}`,
      source: 'business',
      area: schedule.scheduleType === 'monitoring' ? 'monitoring' : 'operations',
      areaLabel: schedule.scheduleType === 'monitoring' ? '监测管理' : '运营工作',
      title: `排班预警：${warning.staffName || '成员'} 需要调整`,
      owner: warning.staffName || '排班负责人',
      priority: warning.severity === 'danger' ? 'urgent' : 'high',
      tag: '排班规则',
      sop: '排班规则检查',
      desc: warning.message || '请检查排班规则冲突。',
      col: 'todo',
      targetId: schedule.id || schedule.weekStart || '',
      targetType: 'schedule-warning',
    }))
}
