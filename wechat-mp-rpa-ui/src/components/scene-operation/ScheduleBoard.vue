<script setup>
import { computed } from 'vue'
import { validateSchedule } from './scheduleUtils.js'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  staff: { type: Array, default: () => [] },
  readonly: { type: Boolean, default: false },
  warnings: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:modelValue', 'warnings-change'])

const staffOptions = computed(() =>
  props.staff
    .map((item) => ({
      id: String(item.id || item.name || '').trim(),
      name: String(item.name || '').trim(),
      role: String(item.position || item.department || '').trim(),
      status: String(item.status || '').trim(),
    }))
    .filter((item) => item.name),
)

function cloneDays() {
  return JSON.parse(JSON.stringify(Array.isArray(props.modelValue) ? props.modelValue : []))
}

function emitDays(days) {
  emit('update:modelValue', days)
  emit('warnings-change', validateSchedule(days, props.staff))
}

const boardWarnings = computed(() => {
  const provided = Array.isArray(props.warnings) ? props.warnings : []
  return provided.length ? provided : validateSchedule(props.modelValue, props.staff)
})

function warningsForShift(day, shift) {
  const staffKey = String(shift?.staffId || shift?.staffName || shift?.staff || '').trim()
  if (!staffKey) return []
  const date = String(day?.date || '').trim()
  return boardWarnings.value.filter((warning) => (
    warning.staffId === staffKey
    || warning.staffName === staffKey
    || warning.date === date && (warning.staffId === staffKey || warning.staffName === staffKey)
  ))
}

function findStaff(value) {
  const target = String(value || '').trim()
  if (!target) return null
  return staffOptions.value.find((item) => item.id === target || item.name === target) || null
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

function assignStaff(dayIndex, shiftIndex, staff) {
  updateShift(dayIndex, shiftIndex, (shift) => {
    shift.staffId = staff?.id || ''
    shift.staffName = staff?.name || ''
    shift.staff = staff?.name || ''
    if (!shift.role && staff?.role) shift.role = staff.role
  })
}

function handleStaffSelect(dayIndex, shiftIndex, event) {
  const staff = findStaff(event.target.value)
  assignStaff(dayIndex, shiftIndex, staff || null)
}

function handleManualStaff(dayIndex, shiftIndex, value) {
  const staff = findStaff(value)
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
    shift.staff = ''
    shift.staffId = ''
    shift.staffName = ''
    shift.role = ''
    shift.notes = ''
  })
}

function handleDragStart(staff, event) {
  if (props.readonly) return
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

function shiftTypeLabel(value) {
  const map = {
    earlyLate: '早晚',
    day: '白班',
    custom: '自定义',
  }
  return map[value] || value || '班次'
}
</script>

<template>
  <section class="schedule-board">
    <div class="schedule-board__topline">
      <div class="schedule-board__pool" aria-label="成员池">
        <div class="schedule-board__pool-head">
          <span>成员池</span>
          <strong>{{ staffOptions.length }}</strong>
        </div>
        <div class="schedule-board__staff-list">
          <button
            v-for="person in staffOptions"
            :key="person.id || person.name"
            type="button"
            class="schedule-board__staff"
            :class="{ 'is-disabled': readonly }"
            draggable="true"
            :disabled="readonly"
            @dragstart="handleDragStart(person, $event)"
          >
            <strong>{{ person.name }}</strong>
            <span>{{ person.role || '待补充岗位' }}</span>
          </button>
          <p v-if="!staffOptions.length" class="schedule-board__empty">
            先在运营工作里添加成员，也可以在表格里手动填写姓名。
          </p>
        </div>
      </div>

      <div class="schedule-board__warnings" :class="{ 'is-empty': !boardWarnings.length }" aria-live="polite">
        <div class="schedule-board__warnings-head">
          <span>规则预警</span>
          <strong>{{ boardWarnings.length }}</strong>
        </div>
        <template v-if="boardWarnings.length">
          <p v-for="warning in boardWarnings.slice(0, 4)" :key="warning.id || warning.message" :class="`is-${warning.severity || 'warning'}`">
            {{ warning.message }}
          </p>
        </template>
        <p v-else>当前排班规则正常。</p>
      </div>
    </div>

    <div class="schedule-board__table-shell" aria-label="周排班表格">
      <table class="schedule-board__table">
        <thead>
          <tr>
            <th class="schedule-board__sticky-col">班次</th>
            <th v-for="(day, dayIndex) in modelValue" :key="day.id || `${day.date}-${dayIndex}`">
              <div class="schedule-board__day-head">
                <strong>{{ day.dayName || `第 ${dayIndex + 1} 天` }}</strong>
                <input
                  class="schedule-board__date"
                  type="date"
                  :value="day.date"
                  :disabled="readonly"
                  @change="updateDay(dayIndex, 'date', $event.target.value)"
                />
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(_, shiftIndex) in (modelValue[0]?.shifts || [])"
            :key="`schedule-row-${shiftIndex}`"
          >
            <th class="schedule-board__sticky-col schedule-board__shift-title">
              <strong>{{ modelValue[0]?.shifts?.[shiftIndex]?.name || `班次 ${shiftIndex + 1}` }}</strong>
              <span>{{ shiftTypeLabel(modelValue[0]?.shifts?.[shiftIndex]?.shiftType) }}</span>
              <small>{{ modelValue[0]?.shifts?.[shiftIndex]?.time || '待设置时段' }}</small>
            </th>
            <td
              v-for="(day, dayIndex) in modelValue"
              :key="`${day.id || day.date || dayIndex}-${shiftIndex}`"
              class="schedule-board__cell"
              :class="{ 'is-filled': day.shifts?.[shiftIndex]?.staff || day.shifts?.[shiftIndex]?.staffName, 'has-warning': warningsForShift(day, day.shifts?.[shiftIndex]).length }"
              @dragover.prevent
              @drop.prevent="handleDrop(dayIndex, shiftIndex, $event)"
            >
              <template v-if="day.shifts?.[shiftIndex]">
                <div class="schedule-board__cell-main">
                  <select
                    class="schedule-board__control"
                    :value="day.shifts[shiftIndex].staffId || ''"
                    :disabled="readonly || !staffOptions.length"
                    @change="handleStaffSelect(dayIndex, shiftIndex, $event)"
                  >
                    <option value="">选择成员</option>
                    <option v-for="person in staffOptions" :key="person.id || person.name" :value="person.id">
                      {{ person.name }}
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
          <tr class="schedule-board__handover-row">
            <th class="schedule-board__sticky-col">交接备注</th>
            <td v-for="(day, dayIndex) in modelValue" :key="`handover-${day.id || day.date || dayIndex}`">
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
  gap: 12px;
}

.schedule-board__topline {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 0.42fr);
  gap: 12px;
  align-items: stretch;
}

.schedule-board__pool,
.schedule-board__warnings,
.schedule-board__table-shell {
  border: 1px solid rgba(15, 159, 110, 0.12);
  background: rgba(255, 255, 255, 0.8);
  box-shadow: 0 14px 30px rgba(15, 23, 42, 0.045);
}

.schedule-board__pool {
  padding: 12px;
  border-radius: 18px;
}

.schedule-board__pool-head,
.schedule-board__warnings-head,
.schedule-board__day-head,
.schedule-board__cell-main,
.schedule-board__cell-sub,
.schedule-board__cell-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}

.schedule-board__pool-head,
.schedule-board__warnings-head,
.schedule-board__cell-footer {
  justify-content: space-between;
}

.schedule-board__pool-head span,
.schedule-board__warnings-head span,
.schedule-board__day-head span,
.schedule-board__empty {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__pool-head strong,
.schedule-board__warnings-head strong {
  color: #0f9f6e;
}

.schedule-board__staff-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.schedule-board__staff {
  display: inline-flex;
  flex-direction: column;
  gap: 3px;
  max-width: 150px;
  padding: 9px 11px;
  border: 1px solid rgba(15, 159, 110, 0.18);
  border-radius: 13px;
  background: linear-gradient(135deg, rgba(15, 159, 110, 0.1), rgba(59, 130, 246, 0.05));
  color: var(--text-primary, #1e2329);
  cursor: grab;
  text-align: left;
}

.schedule-board__staff:active {
  cursor: grabbing;
}

.schedule-board__staff.is-disabled {
  cursor: not-allowed;
}

.schedule-board__staff strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}

.schedule-board__staff span {
  overflow: hidden;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.schedule-board__warnings {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px;
  border-color: rgba(245, 158, 11, 0.18);
  border-radius: 18px;
  background: rgba(255, 251, 235, 0.78);
}

.schedule-board__warnings.is-empty {
  border-color: rgba(15, 159, 110, 0.12);
  background: rgba(240, 253, 244, 0.72);
}

.schedule-board__warnings p {
  margin: 0;
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
}

.schedule-board__warnings p.is-danger {
  color: #be123c;
}

.schedule-board__table-shell {
  overflow-x: auto;
  border-radius: 20px;
}

.schedule-board__table {
  width: 100%;
  min-width: 1160px;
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
  width: 150px;
  min-width: 150px;
  background: rgba(248, 250, 252, 0.96) !important;
  box-shadow: 8px 0 18px rgba(15, 23, 42, 0.04);
}

.schedule-board__day-head {
  flex-direction: column;
  align-items: flex-start;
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
  padding: 12px;
}

.schedule-board__shift-title span {
  display: inline-flex;
  width: fit-content;
  margin: 7px 0 6px;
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

.schedule-board__cell {
  min-width: 144px;
  padding: 10px;
  background: rgba(255, 255, 255, 0.74);
  transition: background 0.18s ease, box-shadow 0.18s ease;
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
  flex-direction: column;
  align-items: stretch;
  margin-bottom: 6px;
}

.schedule-board__cell-footer {
  align-items: flex-start;
  min-height: 26px;
}

.schedule-board__control,
.schedule-board__handover-input {
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.86);
  color: var(--text-primary, #1e2329);
  font: inherit;
  font-size: 12px;
}

.schedule-board__control {
  min-height: 30px;
  padding: 6px 8px;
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
  padding: 5px 9px;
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

.schedule-board__empty--table {
  padding: 20px;
  text-align: center;
}

@media (max-width: 1023px) {
  .schedule-board__topline {
    grid-template-columns: 1fr;
  }

  .schedule-board__table {
    min-width: 980px;
  }
}
</style>
