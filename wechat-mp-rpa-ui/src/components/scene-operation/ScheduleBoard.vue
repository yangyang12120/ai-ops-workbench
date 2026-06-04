<script setup>
import { computed, ref } from 'vue'
import { validateSchedule, suggestRepair } from './scheduleUtils.js'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  staff: { type: Array, default: () => [] },
  readonly: { type: Boolean, default: false },
  warnings: { type: Array, default: () => [] },
  view: { type: String, default: 'matrix' },
})

const emit = defineEmits(['update:modelValue', 'warnings-change', 'add-shift', 'remove-shift'])

const SENTIMENT_MONITOR_ROLE_TEMPLATE_ID = 'sentiment-monitor-specialist'

const sentimentMonitorDutyHints = [
  { label: '监测', text: '实时查看涉客户风险信息' },
  { label: '预警', text: '发现风险后群内同步预警' },
  { label: '响应', text: '及时群内响应客户需求' },
  { label: '交办', text: '落实上级交办并留痕' },
]

const shiftTypeOptions = [
  { value: 'earlyLate', label: '早晚班' },
  { value: 'day', label: '白班' },
  { value: 'custom', label: '自定义' },
]

const shiftTimePresets = [
  { label: '早晚', shiftType: 'earlyLate', time: '07:00-09:00 / 18:00-22:00' },
  { label: '白班', shiftType: 'day', time: '09:00-18:00' },
  { label: '自定义', shiftType: 'custom', time: '' },
]

const selectedStaffKey = ref('')
const selectedDayIndexes = ref([])

const staffOptions = computed(() =>
  props.staff
    .map((item) => ({
      id: String(item.id || item.name || '').trim(),
      name: String(item.name || '').trim(),
      role: String(item.position || item.department || '').trim(),
      status: String(item.status || '').trim(),
      roleTemplateId: String(item.roleTemplateId || '').trim(),
      directManager: String(item.directManager || '').trim(),
      coreResponsibilities: Array.isArray(item.coreResponsibilities) ? item.coreResponsibilities : [],
      tags: Array.isArray(item.tags) ? item.tags.filter(Boolean) : [],
    }))
    .filter((item) => item.name),
)

const shiftRows = computed(() => props.modelValue[0]?.shifts || [])

const selectedStaff = computed(() => findStaff(selectedStaffKey.value))

const staffLoadLimit = computed(() => Math.max((Array.isArray(props.modelValue) ? props.modelValue.length : 0) || 7, 1))

const staffLoadMap = computed(() => {
  const load = new Map()
  const days = Array.isArray(props.modelValue) ? props.modelValue : []
  days.forEach((day) => {
    ;(day.shifts || []).forEach((shift) => {
      const keys = shiftStaffKeys(shift)
      if (!keys.length) return
      keys.forEach((key) => {
        load.set(key, (load.get(key) || 0) + 1)
      })
    })
  })
  return load
})

const fullStaffCount = computed(() => staffOptions.value.filter((person) => isStaffFull(person)).length)
const availableStaffCount = computed(() => Math.max(staffOptions.value.length - fullStaffCount.value, 0))
const selectedDayCount = computed(() => selectedDayIndexes.value.length)

const boardWarnings = computed(() => {
  const provided = Array.isArray(props.warnings) ? props.warnings : []
  return provided.length ? provided : validateSchedule(props.modelValue, props.staff)
})

const boardStats = computed(() => {
  const days = Array.isArray(props.modelValue) ? props.modelValue : []
  const dayStats = days.map((day, index) => {
    const shifts = Array.isArray(day.shifts) ? day.shifts : []
    const assigned = shifts.filter((shift) => shift.staffName || shift.staff || shift.staffId).length
    return {
      key: day.id || day.date || index,
      label: day.dayName || `第 ${index + 1} 天`,
      date: day.date || '',
      total: shifts.length,
      assigned,
      percent: shifts.length ? Math.round((assigned / shifts.length) * 100) : 0,
    }
  })
  const total = dayStats.reduce((sum, item) => sum + item.total, 0)
  const assigned = dayStats.reduce((sum, item) => sum + item.assigned, 0)
  const workload = new Map()
  days.forEach((day) => {
    ;(day.shifts || []).forEach((shift) => {
      const name = String(shift.staffName || shift.staff || '').trim()
      if (!name) return
      workload.set(name, (workload.get(name) || 0) + 1)
    })
  })
  return {
    total,
    assigned,
    empty: Math.max(total - assigned, 0),
    fillRate: total ? Math.round((assigned / total) * 100) : 0,
    dayStats,
    workload: [...workload.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  }
})

function cloneDays() {
  return JSON.parse(JSON.stringify(Array.isArray(props.modelValue) ? props.modelValue : []))
}

function emitDays(days) {
  emit('update:modelValue', days)
  emit('warnings-change', validateSchedule(days, props.staff))
}

function repairFor(warning) {
  return suggestRepair(warning, props.modelValue, props.staff)
}

function applyRepair(suggestion) {
  if (props.readonly || !suggestion) return
  assignStaff(suggestion.dayIndex, suggestion.shiftIndex, {
    id: suggestion.to?.staffId || '',
    name: suggestion.to?.staffName || '',
    role: suggestion.to?.role || '',
  })
}

function warningsForShift(day, shift) {
  const staffKey = String(shift?.staffId || shift?.staffName || shift?.staff || '').trim()
  const date = String(day?.date || '').trim()
  return boardWarnings.value.filter((warning) => (
    (staffKey && (warning.staffId === staffKey || warning.staffName === staffKey))
    || (date && warning.date === date && (!warning.staffId || warning.staffId === staffKey || warning.staffName === staffKey))
  ))
}

function findStaff(value) {
  const target = String(value || '').trim()
  if (!target) return null
  return staffOptions.value.find((item) => item.id === target || item.name === target) || null
}

function staffKey(staff) {
  return String(staff?.id || staff?.name || '').trim()
}

function staffKeys(staff) {
  return [...new Set([staff?.id, staff?.name].map((item) => String(item || '').trim()).filter(Boolean))]
}

function shiftStaffKeys(shift) {
  return [...new Set([shift?.staffId, shift?.staffName, shift?.staff].map((item) => String(item || '').trim()).filter(Boolean))]
}

function staffLoadFor(staff) {
  return Math.max(0, ...staffKeys(staff).map((key) => staffLoadMap.value.get(key) || 0))
}

function isStaffFull(staff) {
  return staffLoadFor(staff) >= staffLoadLimit.value
}

function staffCapacityLabel(staff) {
  const count = staffLoadFor(staff)
  const limit = staffLoadLimit.value
  return count >= limit ? `本周已满 ${count}/${limit}` : `本周 ${count}/${limit}`
}

function isShiftAssignedToStaff(shift, staff) {
  const shiftKeys = new Set(shiftStaffKeys(shift))
  return staffKeys(staff).some((key) => shiftKeys.has(key))
}

function canAssignStaffToShift(staff, shift) {
  if (!staff?.name) return true
  if (isShiftAssignedToStaff(shift, staff)) return true
  return !isStaffFull(staff)
}

function isStaffOptionDisabled(staff, shift) {
  return Boolean(staff?.name && !canAssignStaffToShift(staff, shift))
}

function canAssignSelectedStaff(shift) {
  return Boolean(selectedStaff.value && canAssignStaffToShift(selectedStaff.value, shift))
}

function isSelectedStaff(staff) {
  const key = staffKey(staff)
  return Boolean(key && key === selectedStaffKey.value)
}

function selectStaff(staff) {
  if (props.readonly) return
  if (isStaffFull(staff) && !isSelectedStaff(staff)) return
  const key = staffKey(staff)
  selectedStaffKey.value = key && key !== selectedStaffKey.value ? key : ''
}

function clearSelectedStaff() {
  selectedStaffKey.value = ''
}

function staffForShift(shift) {
  return findStaff(shift?.staffId) || findStaff(shift?.staffName || shift?.staff)
}

function isSentimentMonitorStaff(staff) {
  if (!staff) return false
  return staff.roleTemplateId === SENTIMENT_MONITOR_ROLE_TEMPLATE_ID
    || staff.role === '舆情监测专员'
    || staff.role.includes('舆情监测专员')
}

function dutyHintsForShift(shift) {
  const staff = staffForShift(shift)
  if (!isSentimentMonitorStaff(staff)) return []
  return sentimentMonitorDutyHints
}

function updateShift(dayIndex, shiftIndex, updater) {
  if (props.readonly) return
  const days = cloneDays()
  const shift = days[dayIndex]?.shifts?.[shiftIndex]
  if (!shift) return
  updater(shift, days[dayIndex])
  emitDays(days)
}

function updateDay(dayIndex, key, value) {
  if (props.readonly) return
  const days = cloneDays()
  if (!days[dayIndex]) return
  days[dayIndex][key] = value
  emitDays(days)
}

function updateShiftRow(shiftIndex, updater) {
  if (props.readonly) return
  const days = cloneDays()
  days.forEach((day) => {
    const shift = day?.shifts?.[shiftIndex]
    if (shift) updater(shift)
  })
  emitDays(days)
}

function setShiftRowField(shiftIndex, key, value) {
  updateShiftRow(shiftIndex, (shift) => {
    shift[key] = value
  })
}

function applyShiftTimePreset(shiftIndex, preset) {
  updateShiftRow(shiftIndex, (shift) => {
    shift.shiftType = preset.shiftType
    shift.time = preset.time
  })
}

function assignStaff(dayIndex, shiftIndex, staff) {
  const currentShift = props.modelValue?.[dayIndex]?.shifts?.[shiftIndex]
  if (staff?.name && !canAssignStaffToShift(staff, currentShift)) return
  updateShift(dayIndex, shiftIndex, (shift) => {
    shift.staffId = staff?.id || ''
    shift.staffName = staff?.name || ''
    shift.staff = staff?.name || ''
    if (!shift.role && staff?.role) shift.role = staff.role
  })
}

function assignSelectedStaff(dayIndex, shiftIndex) {
  if (!selectedStaff.value) return
  assignStaff(dayIndex, shiftIndex, selectedStaff.value)
}

function handleStaffSelect(dayIndex, shiftIndex, event) {
  const staff = findStaff(event.target.value)
  const currentShift = props.modelValue?.[dayIndex]?.shifts?.[shiftIndex]
  if (staff && !canAssignStaffToShift(staff, currentShift)) {
    event.target.value = currentShift?.staffId || ''
    return
  }
  assignStaff(dayIndex, shiftIndex, staff || null)
}

function handleManualStaff(dayIndex, shiftIndex, value) {
  const staff = findStaff(value)
  const currentShift = props.modelValue?.[dayIndex]?.shifts?.[shiftIndex]
  if (staff && !canAssignStaffToShift(staff, currentShift)) return
  updateShift(dayIndex, shiftIndex, (shift) => {
    shift.staff = value
    shift.staffName = value
    shift.staffId = staff?.id || ''
    if (!shift.role && staff?.role) shift.role = staff.role
  })
}

function setShiftField(dayIndex, shiftIndex, key, value) {
  updateShift(dayIndex, shiftIndex, (shift) => {
    shift[key] = value
  })
}

function clearShift(dayIndex, shiftIndex) {
  updateShift(dayIndex, shiftIndex, (shift) => {
    clearShiftAssignment(shift)
  })
}

function handleDragStart(staff, event) {
  if (props.readonly) return
  if (isStaffFull(staff)) {
    event.preventDefault()
    return
  }
  selectedStaffKey.value = staffKey(staff)
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('application/json', JSON.stringify(staff))
  event.dataTransfer.setData('text/plain', staff.name)
}

function handleDrop(dayIndex, shiftIndex, event) {
  if (props.readonly) return
  const raw = event.dataTransfer.getData('application/json')
  const fallbackName = event.dataTransfer.getData('text/plain')
  let staff = null
  if (raw) {
    try {
      staff = JSON.parse(raw)
    } catch {
      staff = null
    }
  }
  staff = staff || findStaff(fallbackName) || { id: '', name: fallbackName, role: '' }
  assignStaff(dayIndex, shiftIndex, staff)
}

function clearShiftAssignment(shift) {
  if (!shift) return
  shift.staff = ''
  shift.staffId = ''
  shift.staffName = ''
  shift.role = ''
  shift.notes = ''
}

function isDaySelected(dayIndex) {
  return selectedDayIndexes.value.includes(dayIndex)
}

function toggleDaySelection(dayIndex) {
  if (props.readonly) return
  const set = new Set(selectedDayIndexes.value)
  if (set.has(dayIndex)) set.delete(dayIndex)
  else set.add(dayIndex)
  selectedDayIndexes.value = [...set].sort((a, b) => a - b)
}

function clearDaySelection() {
  selectedDayIndexes.value = []
}

function clearSelectedDays() {
  if (props.readonly || !selectedDayIndexes.value.length) return
  const selected = new Set(selectedDayIndexes.value)
  const days = cloneDays()
  days.forEach((day, dayIndex) => {
    if (!selected.has(dayIndex)) return
    ;(day.shifts || []).forEach((shift) => clearShiftAssignment(shift))
  })
  clearDaySelection()
  emitDays(days)
}

function shiftTypeLabel(value) {
  const map = {
    earlyLate: '早晚',
    day: '白班',
    custom: '自定义',
  }
  return map[value] || value || '班次'
}

function formatDayDate(dateText) {
  const text = String(dateText || '').trim()
  if (!text) return '待设置'
  const parts = text.split('-')
  if (parts.length === 3) return `${parts[1]}/${parts[2]}`
  return text
}

function emitAddShift() {
  if (props.readonly) return
  emit('add-shift')
}

function emitRemoveShift(shiftIndex) {
  if (props.readonly) return
  if (shiftRows.value.length <= 1) return
  emit('remove-shift', shiftIndex)
}

const calendarColumns = computed(() => {
  const days = Array.isArray(props.modelValue) ? props.modelValue : []
  return days.map((day, dayIndex) => ({
    key: day.id || day.date || `day-${dayIndex}`,
    dayIndex,
    label: day.dayName || `第 ${dayIndex + 1} 天`,
    date: day.date || '',
    handoverNotes: day.handoverNotes || '',
    shifts: Array.isArray(day.shifts) ? day.shifts : [],
    stat: boardStats.value.dayStats[dayIndex] || { percent: 0, assigned: 0, total: 0 },
  }))
})
</script>

<template>
  <section class="schedule-board">
    <div class="schedule-board__insight">
      <article class="schedule-board__metric schedule-board__metric--primary">
        <span>已分配率</span>
        <strong>{{ boardStats.fillRate }}%</strong>
        <div class="schedule-board__progress" aria-hidden="true">
          <i :style="{ width: `${boardStats.fillRate}%` }"></i>
        </div>
      </article>
      <article class="schedule-board__metric">
        <span>总班次</span>
        <strong>{{ boardStats.total }}</strong>
        <small>{{ boardStats.assigned }} 已排 / {{ boardStats.empty }} 待排</small>
      </article>
      <article class="schedule-board__metric">
        <span>规则预警</span>
        <strong>{{ boardWarnings.length }}</strong>
        <small>{{ boardWarnings.length ? '需要复核' : '当前正常' }}</small>
      </article>
      <article class="schedule-board__metric">
        <span>成员负载</span>
        <strong>{{ boardStats.workload.length }}</strong>
        <small>{{ staffOptions.length }} 人可排</small>
      </article>
    </div>

    <div class="schedule-board__visual-row">
      <div class="schedule-board__coverage" aria-label="每日覆盖率">
        <div
          v-for="day in boardStats.dayStats"
          :key="day.key"
          class="schedule-board__day-bar"
          :title="`${day.label} ${day.percent}%`"
        >
          <span>{{ day.label }}</span>
          <div><i :style="{ height: `${Math.max(day.percent, 6)}%` }"></i></div>
          <b>{{ day.assigned }}/{{ day.total }}</b>
        </div>
      </div>
      <div class="schedule-board__workload">
        <div class="schedule-board__workload-head">
          <span>负载排行</span>
          <strong>{{ boardStats.workload[0]?.name || '暂无' }}</strong>
        </div>
        <div v-if="boardStats.workload.length" class="schedule-board__workload-list">
          <div v-for="person in boardStats.workload" :key="person.name" class="schedule-board__workload-item">
            <span>{{ person.name }}</span>
            <i :style="{ width: `${Math.max((person.count / Math.max(boardStats.workload[0]?.count || 1, 1)) * 100, 8)}%` }"></i>
            <b>{{ person.count }}</b>
          </div>
        </div>
        <p v-else class="schedule-board__empty">还没有排入成员，先在矩阵单元格里选择或拖入成员。</p>
      </div>
    </div>

    <div class="schedule-board__toolbelt">
      <details class="schedule-board__drawer schedule-board__drawer--staff" open>
        <summary>
          <span>成员池</span>
          <strong>{{ availableStaffCount }}/{{ staffOptions.length }}</strong>
        </summary>
        <div class="schedule-board__staff-list">
          <button
            v-for="person in staffOptions"
            :key="person.id || person.name"
            type="button"
            class="schedule-board__staff"
            :class="{ 'is-disabled': readonly || isStaffFull(person), 'is-full': isStaffFull(person), 'is-selected': isSelectedStaff(person) }"
            :draggable="!readonly && !isStaffFull(person)"
            :disabled="readonly || isStaffFull(person)"
            :aria-pressed="isSelectedStaff(person)"
            @click="selectStaff(person)"
            @dragstart="handleDragStart(person, $event)"
          >
            <strong>{{ person.name }}</strong>
            <span>{{ person.role || '待补充岗位' }}</span>
            <em class="schedule-board__staff-load">{{ staffCapacityLabel(person) }}</em>
            <em v-if="person.tags.length">{{ person.tags.slice(0, 2).join(' / ') }}</em>
          </button>
          <p v-if="!staffOptions.length" class="schedule-board__empty">
            先在运营工作里添加成员，也可以直接在矩阵单元格手动填写姓名。
          </p>
        </div>
      </details>

      <details class="schedule-board__drawer" :open="boardWarnings.length > 0">
        <summary>
          <span>规则预警</span>
          <strong>{{ boardWarnings.length }}</strong>
        </summary>
        <div class="schedule-board__warning-list" aria-live="polite">
          <div
            v-for="warning in boardWarnings.slice(0, 6)"
            :key="warning.id || warning.message"
            class="schedule-board__warning-row"
            :class="`is-${warning.severity || 'warning'}`"
          >
            <p>{{ warning.message }}</p>
            <button
              v-if="!readonly && repairFor(warning)"
              type="button"
              class="schedule-board__repair-pill"
              :title="repairFor(warning).detail"
              @click="applyRepair(repairFor(warning))"
            >
              智能调班 · {{ repairFor(warning).summary }}
            </button>
          </div>
          <p v-if="!boardWarnings.length">当前排班规则正常。</p>
        </div>
      </details>
    </div>

    <div v-if="!readonly && selectedDayCount" class="schedule-board__batchbar" aria-live="polite">
      <div>
        <span>已选 {{ selectedDayCount }} 天</span>
        <strong>批量清空这些日期的成员、职责和备注，保留班次模板。</strong>
      </div>
      <button type="button" class="schedule-board__batchbar-clear" @click="clearSelectedDays">清空所选列</button>
      <button type="button" class="schedule-board__batchbar-cancel" @click="clearDaySelection">取消选择</button>
    </div>

    <div v-if="!readonly && selectedStaff" class="schedule-board__quick-assign" aria-live="polite">
      <div>
        <span>已选成员</span>
        <strong>{{ selectedStaff.name }}</strong>
        <small>{{ selectedStaff.role || '待补充岗位' }}</small>
      </div>
      <p>横向滑到任意日期和班次，点击单元格里的“填入已选”，不用拖着卡片穿过长表。</p>
      <button type="button" @click="clearSelectedStaff">取消选择</button>
    </div>

    <div v-if="view === 'calendar'" class="schedule-board__calendar" aria-label="周排班日历">
      <div
        v-for="column in calendarColumns"
        :key="column.key"
        class="schedule-board__calendar-col"
        :class="{ 'is-day-selected': isDaySelected(column.dayIndex) }"
      >
        <header class="schedule-board__calendar-head">
          <strong>{{ column.label }}</strong>
          <span>{{ formatDayDate(column.date) }}</span>
          <small>{{ column.stat.assigned }}/{{ column.stat.total }} · {{ column.stat.percent }}%</small>
          <button
            v-if="!readonly"
            type="button"
            class="schedule-board__day-select"
            :class="{ 'is-active': isDaySelected(column.dayIndex) }"
            @click="toggleDaySelection(column.dayIndex)"
          >
            {{ isDaySelected(column.dayIndex) ? '已选' : '选择' }}
          </button>
        </header>
        <div class="schedule-board__calendar-cards">
          <article
            v-for="(shift, shiftIndex) in column.shifts"
            :key="shift.id || `${column.key}-${shiftIndex}`"
            class="schedule-board__calendar-card"
            :class="{ 'is-filled': shift.staffName || shift.staff, 'has-warning': warningsForShift({ date: column.date }, shift).length }"
            @dragover.prevent
            @drop.prevent="handleDrop(column.dayIndex, shiftIndex, $event)"
          >
            <header>
              <strong>{{ shift.name || `班次 ${shiftIndex + 1}` }}</strong>
              <span>{{ shift.time || '待设置时段' }}</span>
            </header>
            <button
              v-if="selectedStaff"
              type="button"
              class="schedule-board__assign-selected"
              :disabled="readonly || !canAssignSelectedStaff(shift)"
              @click="assignSelectedStaff(column.dayIndex, shiftIndex)"
            >
              填入 {{ selectedStaff.name }}
            </button>
            <select
              class="schedule-board__control"
              :value="shift.staffId || ''"
              :disabled="readonly || !staffOptions.length"
              @change="handleStaffSelect(column.dayIndex, shiftIndex, $event)"
            >
              <option value="">选择成员</option>
              <option
                v-for="person in staffOptions"
                :key="person.id || person.name"
                :value="person.id"
                :disabled="isStaffOptionDisabled(person, shift)"
              >
                {{ person.name }}{{ isStaffOptionDisabled(person, shift) ? '（已满）' : '' }}
              </option>
            </select>
            <input
              class="schedule-board__control"
              type="text"
              :value="shift.staffName || shift.staff"
              :disabled="readonly"
              placeholder="手动填写姓名"
              @input="handleManualStaff(column.dayIndex, shiftIndex, $event.target.value)"
            />
            <input
              class="schedule-board__control"
              type="text"
              :value="shift.role"
              :disabled="readonly"
              placeholder="职责"
              @input="setShiftField(column.dayIndex, shiftIndex, 'role', $event.target.value)"
            />
            <input
              class="schedule-board__control"
              type="text"
              :value="shift.notes"
              :disabled="readonly"
              placeholder="备注"
              @input="setShiftField(column.dayIndex, shiftIndex, 'notes', $event.target.value)"
            />
            <div v-if="dutyHintsForShift(shift).length" class="schedule-board__duty-hints" aria-label="岗位职责提示">
              <span
                v-for="hint in dutyHintsForShift(shift)"
                :key="`${shift.id || shiftIndex}-${hint.label}`"
                :title="hint.text"
              >
                <b>{{ hint.label }}</b>{{ hint.text }}
              </span>
            </div>
            <footer>
              <span v-if="warningsForShift({ date: column.date }, shift).length" class="schedule-board__cell-warning">
                {{ warningsForShift({ date: column.date }, shift)[0].message }}
              </span>
              <button
                type="button"
                class="schedule-board__clear"
                :disabled="readonly"
                @click="clearShift(column.dayIndex, shiftIndex)"
              >
                清空
              </button>
            </footer>
          </article>
          <button
            v-if="!readonly"
            type="button"
            class="schedule-board__calendar-add"
            @click="emitAddShift"
          >
            + 添加班次
          </button>
        </div>
        <textarea
          class="schedule-board__handover-input"
          :value="column.handoverNotes"
          :disabled="readonly"
          rows="2"
          placeholder="当天交接备注"
          @input="updateDay(column.dayIndex, 'handoverNotes', $event.target.value)"
        />
      </div>
      <div v-if="!modelValue.length" class="schedule-board__empty schedule-board__empty--table">
        暂无排班日期，请先选择周起始日。
      </div>
    </div>

    <div v-else class="schedule-board__table-shell" aria-label="周排班矩阵">
      <table class="schedule-board__table">
        <thead>
          <tr>
            <th class="schedule-board__sticky-col">班次</th>
            <th class="schedule-board__sticky-note-col">排班说明</th>
            <th
              v-for="(day, dayIndex) in modelValue"
              :key="day.id || `${day.date}-${dayIndex}`"
              :class="{ 'is-day-selected': isDaySelected(dayIndex) }"
            >
              <div class="schedule-board__day-head">
                <strong>{{ day.dayName || `第 ${dayIndex + 1} 天` }}</strong>
                <span class="schedule-board__day-date">{{ formatDayDate(day.date) }}</span>
                <span>{{ boardStats.dayStats[dayIndex]?.percent || 0 }}% 已排</span>
                <button
                  v-if="!readonly"
                  type="button"
                  class="schedule-board__day-select"
                  :class="{ 'is-active': isDaySelected(dayIndex) }"
                  @click="toggleDaySelection(dayIndex)"
                >
                  {{ isDaySelected(dayIndex) ? '已选' : '选择' }}
                </button>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(_, shiftIndex) in shiftRows"
            :key="`schedule-row-${shiftIndex}`"
          >
            <th class="schedule-board__sticky-col schedule-board__shift-title">
              <div class="schedule-board__shift-title-row">
                <strong>{{ shiftRows[shiftIndex]?.name || `班次 ${shiftIndex + 1}` }}</strong>
                <button
                  v-if="!readonly && shiftRows.length > 1"
                  type="button"
                  class="schedule-board__row-btn schedule-board__row-btn--remove"
                  :aria-label="`删除班次 ${shiftIndex + 1}`"
                  title="删除该班次行"
                  @click="emitRemoveShift(shiftIndex)"
                >
                  −
                </button>
              </div>
              <template v-if="!readonly">
                <input
                  class="schedule-board__shift-input"
                  type="text"
                  :value="shiftRows[shiftIndex]?.name || ''"
                  placeholder="班次名称"
                  @input="setShiftRowField(shiftIndex, 'name', $event.target.value)"
                />
                <select
                  class="schedule-board__shift-input"
                  :value="shiftRows[shiftIndex]?.shiftType || 'custom'"
                  @change="setShiftRowField(shiftIndex, 'shiftType', $event.target.value)"
                >
                  <option v-for="item in shiftTypeOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
                <input
                  class="schedule-board__shift-input"
                  type="text"
                  :value="shiftRows[shiftIndex]?.time || ''"
                  placeholder="例如 13:00-17:00"
                  @input="setShiftRowField(shiftIndex, 'time', $event.target.value)"
                />
                <div class="schedule-board__shift-presets" aria-label="班次时段快捷设置">
                  <button
                    v-for="preset in shiftTimePresets"
                    :key="`${shiftIndex}-${preset.label}`"
                    type="button"
                    @click="applyShiftTimePreset(shiftIndex, preset)"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </template>
              <template v-else>
                <span>{{ shiftTypeLabel(shiftRows[shiftIndex]?.shiftType) }}</span>
                <small>{{ shiftRows[shiftIndex]?.time || '待设置时段' }}</small>
              </template>
            </th>
            <td class="schedule-board__sticky-note-col schedule-board__shift-note-cell">
              <textarea
                v-if="!readonly"
                class="schedule-board__shift-input schedule-board__shift-desc"
                :value="shiftRows[shiftIndex]?.description || ''"
                placeholder="说明该班次的用途、监测重点或交接口径"
                rows="3"
                @input="setShiftRowField(shiftIndex, 'description', $event.target.value)"
              />
              <p v-else>{{ shiftRows[shiftIndex]?.description || '未填写说明' }}</p>
            </td>
            <td
              v-for="(day, dayIndex) in modelValue"
              :key="`${day.id || day.date || dayIndex}-${shiftIndex}`"
              class="schedule-board__cell"
              :class="{ 'is-filled': day.shifts?.[shiftIndex]?.staff || day.shifts?.[shiftIndex]?.staffName, 'has-warning': warningsForShift(day, day.shifts?.[shiftIndex]).length, 'is-day-selected': isDaySelected(dayIndex) }"
              @dragover.prevent
              @drop.prevent="handleDrop(dayIndex, shiftIndex, $event)"
            >
              <template v-if="day.shifts?.[shiftIndex]">
                <button
                  v-if="selectedStaff"
                  type="button"
                  class="schedule-board__assign-selected"
                  :disabled="readonly || !canAssignSelectedStaff(day.shifts[shiftIndex])"
                  @click="assignSelectedStaff(dayIndex, shiftIndex)"
                >
                  填入 {{ selectedStaff.name }}
                </button>
                <div class="schedule-board__cell-main">
                  <select
                    class="schedule-board__control"
                    :value="day.shifts[shiftIndex].staffId || ''"
                    :disabled="readonly || !staffOptions.length"
                    @change="handleStaffSelect(dayIndex, shiftIndex, $event)"
                  >
                    <option value="">选择成员</option>
                    <option
                      v-for="person in staffOptions"
                      :key="person.id || person.name"
                      :value="person.id"
                      :disabled="isStaffOptionDisabled(person, day.shifts[shiftIndex])"
                    >
                      {{ person.name }}{{ isStaffOptionDisabled(person, day.shifts[shiftIndex]) ? '（已满）' : '' }}
                    </option>
                  </select>
                  <input
                    class="schedule-board__control"
                    type="text"
                    :value="day.shifts[shiftIndex].staffName || day.shifts[shiftIndex].staff"
                    :disabled="readonly"
                    placeholder="手动填写姓名"
                    @input="handleManualStaff(dayIndex, shiftIndex, $event.target.value)"
                  />
                </div>
                <div class="schedule-board__cell-sub">
                  <input
                    class="schedule-board__control"
                    type="text"
                    :value="day.shifts[shiftIndex].role"
                    :disabled="readonly"
                    placeholder="职责"
                    @input="setShiftField(dayIndex, shiftIndex, 'role', $event.target.value)"
                  />
                  <input
                    class="schedule-board__control"
                    type="text"
                    :value="day.shifts[shiftIndex].notes"
                    :disabled="readonly"
                    placeholder="备注"
                    @input="setShiftField(dayIndex, shiftIndex, 'notes', $event.target.value)"
                  />
                </div>
                <div v-if="dutyHintsForShift(day.shifts[shiftIndex]).length" class="schedule-board__duty-hints" aria-label="岗位职责提示">
                  <span
                    v-for="hint in dutyHintsForShift(day.shifts[shiftIndex])"
                    :key="`${day.id || day.date || dayIndex}-${shiftIndex}-${hint.label}`"
                    :title="hint.text"
                  >
                    <b>{{ hint.label }}</b>{{ hint.text }}
                  </span>
                </div>
                <div class="schedule-board__cell-footer">
                  <span v-if="warningsForShift(day, day.shifts[shiftIndex]).length" class="schedule-board__cell-warning">
                    {{ warningsForShift(day, day.shifts[shiftIndex])[0].message }}
                  </span>
                  <button
                    type="button"
                    class="schedule-board__clear"
                    :disabled="readonly"
                    @click="clearShift(dayIndex, shiftIndex)"
                  >
                    清空
                  </button>
                </div>
              </template>
            </td>
          </tr>
          <tr v-if="!readonly" class="schedule-board__add-row">
            <th class="schedule-board__sticky-col">
              <button
                type="button"
                class="schedule-board__row-btn schedule-board__row-btn--add"
                @click="emitAddShift"
              >
                + 添加班次
              </button>
            </th>
            <td class="schedule-board__sticky-note-col"></td>
            <td :colspan="Math.max(modelValue.length, 1)"></td>
          </tr>
          <tr class="schedule-board__handover-row">
            <th class="schedule-board__sticky-col">交接备注</th>
            <th class="schedule-board__sticky-note-col"></th>
            <td
              v-for="(day, dayIndex) in modelValue"
              :key="`handover-${day.id || day.date || dayIndex}`"
              :class="{ 'is-day-selected': isDaySelected(dayIndex) }"
            >
              <textarea
                class="schedule-board__handover-input"
                :value="day.handoverNotes"
                :disabled="readonly"
                rows="2"
                placeholder="当天热点、预警、协同依赖"
                @input="updateDay(dayIndex, 'handoverNotes', $event.target.value)"
              />
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!modelValue.length" class="schedule-board__empty schedule-board__empty--table">
        暂无排班日期，请先选择周起始日。
      </div>
    </div>
  </section>
</template>

<style scoped>
.schedule-board {
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-size: 13px;
}

.schedule-board__calendar {
  display: grid;
  grid-template-columns: repeat(7, minmax(160px, 1fr));
  gap: 12px;
  overflow-x: auto;
  padding: 4px;
}

.schedule-board__calendar-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 180px;
  padding: 12px;
  border: 1px solid rgba(15, 159, 110, 0.13);
  border-radius: 18px;
  background:
    radial-gradient(circle at 100% 0%, rgba(56, 189, 248, 0.08), transparent 30%),
    rgba(255, 255, 255, 0.92);
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.04);
}

.schedule-board__calendar-col.is-day-selected {
  border-color: rgba(14, 203, 129, 0.56);
  background:
    linear-gradient(180deg, rgba(236, 253, 245, 0.9), rgba(255, 255, 255, 0.96));
  box-shadow: inset 3px 0 0 #0ecb81, 0 10px 22px rgba(14, 203, 129, 0.12);
}

.schedule-board__calendar-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-bottom: 8px;
  border-bottom: 1px dashed rgba(15, 23, 42, 0.08);
}

.schedule-board__calendar-head strong {
  color: var(--text-primary, #1e2329);
  font-size: 14px;
}

.schedule-board__calendar-head span {
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 700;
}

.schedule-board__calendar-head small {
  color: var(--text-secondary, #5e6673);
  font-size: 11px;
}

.schedule-board__calendar-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.schedule-board__calendar-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 14px;
  background: rgba(248, 250, 252, 0.86);
  transition: background 0.18s ease, box-shadow 0.18s ease;
}

.schedule-board__calendar-card.is-filled {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(59, 130, 246, 0.05));
}

.schedule-board__calendar-card.has-warning {
  box-shadow: inset 0 0 0 2px rgba(245, 158, 11, 0.32);
}

.schedule-board__calendar-card header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.schedule-board__calendar-card header strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}

.schedule-board__calendar-card header span {
  color: var(--text-secondary, #5e6673);
  font-size: 11px;
}

.schedule-board__calendar-card footer {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  min-height: 26px;
}

.schedule-board__calendar-add {
  border: 1px dashed rgba(15, 159, 110, 0.36);
  border-radius: 12px;
  background: transparent;
  color: #0f9f6e;
  cursor: pointer;
  font-size: 12px;
  font-weight: 700;
  padding: 8px;
}

.schedule-board__calendar-add:hover {
  background: rgba(14, 203, 129, 0.08);
}

.schedule-board__day-date {
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 700;
}

.schedule-board__shift-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.schedule-board__row-btn {
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--text-secondary, #5e6673);
  cursor: pointer;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
  padding: 4px 10px;
  transition: background 0.18s ease, color 0.18s ease;
}

.schedule-board__row-btn:hover {
  background: rgba(15, 159, 110, 0.1);
  color: #0f9f6e;
}

.schedule-board__row-btn--remove {
  width: 24px;
  height: 24px;
  padding: 0;
}

.schedule-board__row-btn--remove:hover {
  background: rgba(225, 29, 72, 0.1);
  color: #be123c;
  border-color: rgba(225, 29, 72, 0.2);
}

.schedule-board__row-btn--add {
  width: 100%;
  border-style: dashed;
  border-color: rgba(15, 159, 110, 0.32);
  color: #0f9f6e;
  padding: 8px 12px;
}

.schedule-board__row-btn--add:hover {
  background: rgba(14, 203, 129, 0.08);
}

.schedule-board__add-row td {
  background: transparent;
  border-right: none;
  border-bottom: none;
}

.schedule-board__add-row th {
  background: rgba(248, 250, 252, 0.6) !important;
  padding: 10px 12px;
}

.schedule-board__insight {
  display: grid;
  grid-template-columns: minmax(210px, 1.25fr) repeat(3, minmax(130px, 0.65fr));
  gap: 10px;
}

.schedule-board__metric,
.schedule-board__visual-row,
.schedule-board__drawer,
.schedule-board__table-shell {
  border: 1px solid rgba(15, 159, 110, 0.13);
  background:
    radial-gradient(circle at 95% 10%, rgba(14, 203, 129, 0.1), transparent 30%),
    rgba(255, 255, 255, 0.88);
  box-shadow: 0 12px 26px rgba(15, 23, 42, 0.045);
}

.schedule-board__metric {
  min-height: 96px;
  padding: 14px;
  border-radius: 18px;
}

.schedule-board__metric span,
.schedule-board__metric small,
.schedule-board__day-head span,
.schedule-board__empty {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__metric strong {
  display: block;
  margin-top: 8px;
  color: var(--text-primary, #1e2329);
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.04em;
}

.schedule-board__metric--primary strong {
  color: #059669;
  font-size: 36px;
}

.schedule-board__progress {
  overflow: hidden;
  height: 8px;
  margin-top: 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.07);
}

.schedule-board__progress i,
.schedule-board__workload-item i,
.schedule-board__day-bar i {
  display: block;
  border-radius: inherit;
  background: linear-gradient(90deg, #0ecb81, #38bdf8);
}

.schedule-board__progress i {
  height: 100%;
  transition: width 0.35s ease;
}

.schedule-board__visual-row {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.65fr);
  gap: 14px;
  padding: 14px;
  border-radius: 20px;
}

.schedule-board__coverage {
  display: grid;
  grid-template-columns: repeat(7, minmax(72px, 1fr));
  gap: 10px;
  min-height: 136px;
}

.schedule-board__day-bar {
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 7px;
  min-height: 128px;
}

.schedule-board__day-bar span,
.schedule-board__day-bar b,
.schedule-board__workload-head span {
  color: var(--text-secondary, #5e6673);
  font-size: 11px;
  font-weight: 700;
}

.schedule-board__day-bar div {
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(15, 159, 110, 0.07), rgba(59, 130, 246, 0.05));
}

.schedule-board__day-bar i {
  width: 100%;
  min-height: 6px;
  transition: height 0.35s ease;
}

.schedule-board__day-bar b {
  color: var(--text-primary, #1e2329);
}

.schedule-board__workload {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 10px;
}

.schedule-board__workload-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.schedule-board__workload-head strong {
  overflow: hidden;
  color: #0f9f6e;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.schedule-board__workload-list {
  display: grid;
  gap: 8px;
}

.schedule-board__workload-item {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) 22px;
  align-items: center;
  gap: 8px;
}

.schedule-board__workload-item span,
.schedule-board__workload-item b {
  overflow: hidden;
  color: var(--text-primary, #1e2329);
  font-size: 12px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.schedule-board__workload-item i {
  height: 8px;
  background: linear-gradient(90deg, rgba(14, 203, 129, 0.35), #0ecb81);
}

.schedule-board__toolbelt {
  position: sticky;
  top: 8px;
  z-index: 7;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(260px, 0.85fr);
  gap: 10px;
}

.schedule-board__drawer {
  overflow: hidden;
  border-radius: 18px;
}

.schedule-board__drawer--staff {
  background:
    radial-gradient(circle at 0% 0%, rgba(14, 203, 129, 0.16), transparent 34%),
    rgba(255, 255, 255, 0.96);
  box-shadow: 0 18px 34px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(16px) saturate(150%);
}

.schedule-board__drawer summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  padding: 10px 13px;
  cursor: pointer;
  list-style: none;
}

.schedule-board__drawer summary::-webkit-details-marker {
  display: none;
}

.schedule-board__drawer summary span {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
  font-weight: 800;
}

.schedule-board__drawer summary strong {
  display: inline-flex;
  min-width: 28px;
  justify-content: center;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.12);
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 800;
  padding: 4px 8px;
}

.schedule-board__staff-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-height: 138px;
  overflow-y: auto;
  padding: 0 12px 12px;
}

.schedule-board__staff {
  display: inline-flex;
  flex-direction: column;
  gap: 3px;
  max-width: 136px;
  padding: 8px 10px;
  border: 1px solid rgba(15, 159, 110, 0.18);
  border-radius: 13px;
  background: linear-gradient(135deg, rgba(15, 159, 110, 0.1), rgba(59, 130, 246, 0.05));
  color: var(--text-primary, #1e2329);
  cursor: grab;
  text-align: left;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}

.schedule-board__staff:hover {
  border-color: rgba(15, 159, 110, 0.36);
  transform: translateY(-1px);
}

.schedule-board__staff:active {
  cursor: grabbing;
}

.schedule-board__staff.is-selected {
  border-color: rgba(14, 203, 129, 0.72);
  background:
    linear-gradient(135deg, rgba(14, 203, 129, 0.2), rgba(56, 189, 248, 0.08)),
    rgba(255, 255, 255, 0.96);
  box-shadow: 0 10px 24px rgba(14, 203, 129, 0.16);
}

.schedule-board__staff.is-disabled {
  cursor: not-allowed;
}

.schedule-board__staff.is-full {
  border-color: rgba(148, 163, 184, 0.26);
  background: rgba(248, 250, 252, 0.8);
  box-shadow: none;
  color: rgba(30, 35, 41, 0.58);
  opacity: 0.72;
  transform: none;
}

.schedule-board__staff.is-full:hover {
  border-color: rgba(148, 163, 184, 0.26);
  transform: none;
}

.schedule-board__staff strong,
.schedule-board__staff span,
.schedule-board__staff em {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.schedule-board__staff strong {
  font-size: 13px;
}

.schedule-board__staff span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__staff em {
  color: #0f9f6e;
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
}

.schedule-board__staff.is-full em {
  color: #64748b;
}

.schedule-board__staff-load {
  color: #0f766e !important;
}

.schedule-board__staff.is-full .schedule-board__staff-load {
  color: #64748b !important;
}

.schedule-board__warning-list {
  display: grid;
  gap: 7px;
  padding: 0 12px 12px;
}

.schedule-board__warning-list > p {
  margin: 0;
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
}

.schedule-board__warning-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.schedule-board__warning-row p {
  flex: 1 1 220px;
  margin: 0;
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
}

.schedule-board__warning-row.is-danger p {
  color: #be123c;
}

.schedule-board__repair-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border: 1px solid rgba(14, 203, 129, 0.28);
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #0f9f6e;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease;
}

.schedule-board__repair-pill:hover {
  background: rgba(14, 203, 129, 0.18);
  transform: translateY(-1px);
}

.schedule-board__repair-pill:focus-visible {
  outline: 2px solid #0ecb81;
  outline-offset: 2px;
}

.schedule-board__quick-assign {
  position: sticky;
  top: 86px;
  z-index: 6;
  display: grid;
  grid-template-columns: minmax(160px, 0.5fr) minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.28);
  border-radius: 18px;
  background:
    radial-gradient(circle at 0% 0%, rgba(14, 203, 129, 0.2), transparent 32%),
    linear-gradient(135deg, rgba(236, 253, 245, 0.98), rgba(240, 249, 255, 0.94));
  box-shadow: 0 16px 34px rgba(15, 23, 42, 0.08);
}

.schedule-board__batchbar {
  position: sticky;
  top: 86px;
  z-index: 6;
  display: grid;
  grid-template-columns: minmax(180px, 0.55fr) auto auto;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.3);
  border-radius: 16px;
  background:
    linear-gradient(135deg, rgba(236, 253, 245, 0.98), rgba(248, 250, 252, 0.98));
  box-shadow: 0 12px 26px rgba(15, 23, 42, 0.07);
}

.schedule-board__batchbar div {
  display: grid;
  gap: 3px;
}

.schedule-board__batchbar span {
  color: #047857;
  font-size: 13px;
  font-weight: 800;
}

.schedule-board__batchbar strong {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
}

.schedule-board__batchbar button {
  min-height: 32px;
  border-radius: 999px;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 800;
  padding: 7px 12px;
}

.schedule-board__batchbar-clear {
  border: 1px solid rgba(225, 29, 72, 0.22);
  background: rgba(255, 241, 242, 0.92);
  color: #be123c;
}

.schedule-board__batchbar-cancel {
  border: 1px solid rgba(15, 23, 42, 0.1);
  background: rgba(255, 255, 255, 0.92);
  color: var(--text-secondary, #5e6673);
}

.schedule-board__quick-assign div {
  display: grid;
  gap: 2px;
}

.schedule-board__quick-assign span,
.schedule-board__quick-assign small,
.schedule-board__quick-assign p {
  margin: 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__quick-assign strong {
  color: #047857;
  font-size: 15px;
}

.schedule-board__quick-assign button,
.schedule-board__assign-selected {
  border: none;
  border-radius: 999px;
  background: linear-gradient(135deg, #0ecb81, #0f9f6e);
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 800;
  box-shadow: 0 10px 20px rgba(14, 203, 129, 0.18);
}

.schedule-board__quick-assign button {
  padding: 8px 12px;
}

.schedule-board__assign-selected {
  width: 100%;
  min-height: 26px;
  margin-bottom: 5px;
  padding: 5px 7px;
}

.schedule-board__assign-selected:disabled {
  cursor: not-allowed;
  filter: grayscale(0.65);
  opacity: 0.52;
  transform: none;
}

.schedule-board__quick-assign button:hover,
.schedule-board__assign-selected:hover {
  filter: brightness(0.98);
  transform: translateY(-1px);
}

.schedule-board__table-shell {
  overflow-x: auto;
  border-radius: 20px;
}

.schedule-board__table {
  width: 100%;
  table-layout: fixed;
  min-width: 1440px;
  border-collapse: separate;
  border-spacing: 0;
}

.schedule-board__table th,
.schedule-board__table td {
  border-right: 1px solid rgba(15, 23, 42, 0.06);
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  vertical-align: top;
}

.schedule-board__table th {
  background: rgba(248, 250, 252, 0.92);
  text-align: left;
}

.schedule-board__table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 11px 12px;
  backdrop-filter: blur(12px);
}

.schedule-board__sticky-col {
  position: sticky;
  left: 0;
  z-index: 3;
  width: 180px;
  min-width: 180px;
  background: rgba(248, 250, 252, 0.97) !important;
  box-shadow: 8px 0 18px rgba(15, 23, 42, 0.04);
}

.schedule-board__sticky-note-col {
  position: sticky;
  left: 180px;
  z-index: 3;
  width: 220px;
  min-width: 220px;
  background: rgba(255, 255, 255, 0.97) !important;
  box-shadow: 8px 0 18px rgba(15, 23, 42, 0.035);
}

.schedule-board__table thead .schedule-board__sticky-note-col {
  z-index: 4;
}

.schedule-board__day-head {
  display: grid;
  gap: 7px;
}

.schedule-board__day-select {
  width: fit-content;
  min-height: 24px;
  border: 1px solid rgba(14, 203, 129, 0.22);
  border-radius: 999px;
  background: rgba(236, 253, 245, 0.86);
  color: #0f766e;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 800;
  padding: 3px 9px;
}

.schedule-board__day-select.is-active {
  border-color: rgba(14, 203, 129, 0.72);
  background: #0ecb81;
  color: #fff;
  box-shadow: 0 6px 14px rgba(14, 203, 129, 0.18);
}

.schedule-board__day-head strong,
.schedule-board__shift-title strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}

.schedule-board__date {
  width: 132px;
  padding: 7px 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--text-primary, #1e2329);
  font-size: 12px;
}

.schedule-board__shift-title {
  padding: 9px 10px;
}

.schedule-board__shift-title span {
  display: inline-flex;
  width: fit-content;
  margin: 5px 0 4px;
  padding: 3px 7px;
  border-radius: 999px;
  background: rgba(15, 159, 110, 0.1);
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 700;
}

.schedule-board__shift-title small {
  display: block;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
}

.schedule-board__shift-input {
  width: 100%;
  min-height: 28px;
  margin-top: 6px;
  padding: 5px 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--text-primary, #1e2329);
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.schedule-board__shift-input::placeholder {
  color: rgba(94, 102, 115, 0.72);
}

.schedule-board__shift-input:focus {
  border-color: rgba(14, 203, 129, 0.52);
  background: #fff;
  box-shadow: 0 0 0 3px rgba(14, 203, 129, 0.1);
}

.schedule-board__shift-desc {
  min-height: 74px;
  max-height: 112px;
  resize: vertical;
  line-height: 1.45;
  font-weight: 600;
}

.schedule-board__shift-note-cell {
  padding: 9px 10px;
  color: var(--text-secondary, #5e6673);
}

.schedule-board__shift-note-cell p {
  margin: 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.55;
}

.schedule-board__shift-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 7px;
}

.schedule-board__shift-presets button {
  flex: 1 1 auto;
  min-width: 42px;
  border: 1px solid rgba(15, 159, 110, 0.16);
  border-radius: 999px;
  background: rgba(236, 253, 245, 0.86);
  color: #0f9f6e;
  cursor: pointer;
  font-size: 10px;
  font-weight: 800;
  padding: 4px 6px;
  transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}

.schedule-board__shift-presets button:hover {
  border-color: rgba(14, 203, 129, 0.38);
  background: rgba(209, 250, 229, 0.96);
  transform: translateY(-1px);
}

.schedule-board__cell {
  min-width: 0;
  padding: 7px;
  background: rgba(255, 255, 255, 0.74);
  transition: background 0.18s ease, box-shadow 0.18s ease;
}

.schedule-board__table th.is-day-selected,
.schedule-board__table td.is-day-selected {
  background: rgba(236, 253, 245, 0.74);
  box-shadow: inset 3px 0 0 rgba(14, 203, 129, 0.72);
}

.schedule-board__cell:hover {
  background: rgba(240, 253, 244, 0.62);
}

.schedule-board__cell.is-filled {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.09), rgba(59, 130, 246, 0.05));
}

.schedule-board__cell.has-warning {
  box-shadow: inset 0 0 0 2px rgba(245, 158, 11, 0.28);
}

.schedule-board__cell-main,
.schedule-board__cell-sub {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  margin-bottom: 5px;
}

.schedule-board__cell-sub {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.schedule-board__cell-footer {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  min-height: 26px;
}

.schedule-board__duty-hints {
  display: grid;
  gap: 4px;
  margin: 2px 0 5px;
  padding: 6px;
  border: 1px solid rgba(15, 159, 110, 0.14);
  border-radius: 12px;
  background:
    radial-gradient(circle at 100% 0%, rgba(56, 189, 248, 0.1), transparent 38%),
    rgba(240, 253, 244, 0.78);
}

.schedule-board__duty-hints span {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 5px;
  color: var(--text-secondary, #5e6673);
  font-size: 11px;
  line-height: 1.45;
}

.schedule-board__duty-hints b {
  color: #047857;
  font-weight: 800;
}

.schedule-board__control,
.schedule-board__handover-input {
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.86);
  color: var(--text-primary, #1e2329);
  font: inherit;
  font-size: 11px;
}

.schedule-board__control {
  min-height: 26px;
  padding: 4px 7px;
}

.schedule-board__clear {
  flex: 0 0 auto;
  border: none;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-secondary, #5e6673);
  cursor: pointer;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 8px;
}

.schedule-board__cell-warning {
  flex: 1 1 auto;
  color: #92400e;
  font-size: 11px;
  line-height: 1.45;
}

.schedule-board__handover-row th,
.schedule-board__handover-row td {
  background: rgba(248, 250, 252, 0.78);
}

.schedule-board__handover-row th {
  padding: 12px;
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}

.schedule-board__handover-row td {
  padding: 10px;
}

.schedule-board__handover-input {
  min-height: 56px;
  padding: 8px;
  resize: vertical;
}

.schedule-board__empty {
  margin: 0;
  line-height: 1.6;
}

.schedule-board__empty--table {
  padding: 20px;
  text-align: center;
}

@media (max-width: 1280px) {
  .schedule-board__insight {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .schedule-board__table {
    min-width: 1360px;
  }
  .schedule-board__calendar {
    grid-template-columns: repeat(7, minmax(140px, 1fr));
    overflow-x: auto;
  }
}

@media (max-width: 1023px) {
  .schedule-board__insight,
  .schedule-board__visual-row,
  .schedule-board__toolbelt,
  .schedule-board__batchbar,
  .schedule-board__quick-assign {
    grid-template-columns: 1fr;
  }

  .schedule-board__coverage {
    grid-template-columns: repeat(7, minmax(64px, 1fr));
    overflow-x: auto;
  }

  .schedule-board__table {
    min-width: 1180px;
  }
}
</style>
