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
    <aside class="schedule-board__pool" aria-label="成员池">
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
          先在运营工作里添加成员，也可以在班次中手动填写姓名。
        </p>
      </div>
      <div v-if="boardWarnings.length" class="schedule-board__warnings" aria-live="polite">
        <strong>规则预警 {{ boardWarnings.length }}</strong>
        <p v-for="warning in boardWarnings.slice(0, 4)" :key="warning.id || warning.message" :class="`is-${warning.severity || 'warning'}`">
          {{ warning.message }}
        </p>
      </div>
    </aside>

    <div class="schedule-board__week" aria-label="周排班看板">
      <article
        v-for="(day, dayIndex) in modelValue"
        :key="day.id || `${day.date}-${dayIndex}`"
        class="schedule-board__day"
      >
        <header class="schedule-board__day-head">
          <div>
            <strong>{{ day.dayName || `第 ${dayIndex + 1} 天` }}</strong>
            <span>{{ day.date || '未设置日期' }}</span>
          </div>
          <input
            class="schedule-board__date"
            type="date"
            :value="day.date"
            :disabled="readonly"
            @change="updateDay(dayIndex, 'date', $event.target.value)"
          />
        </header>

        <div class="schedule-board__cells">
          <div
            v-for="(shift, shiftIndex) in day.shifts"
            :key="shift.id || `${dayIndex}-${shiftIndex}`"
            class="schedule-board__cell"
            :class="{ 'is-filled': shift.staff || shift.staffName, 'has-warning': warningsForShift(day, shift).length }"
            @dragover.prevent
            @drop.prevent="handleDrop(dayIndex, shiftIndex, $event)"
          >
            <div class="schedule-board__shift-head">
              <strong>{{ shift.name || `班次 ${shiftIndex + 1}` }}</strong>
              <span>{{ shiftTypeLabel(shift.shiftType) }}</span>
            </div>
            <p class="schedule-board__time">{{ shift.time || '待设置时段' }}</p>

            <select
              class="schedule-board__control"
              :value="shift.staffId || ''"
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
              :value="shift.staffName || shift.staff"
              :disabled="readonly"
              placeholder="或手动填写姓名"
              @input="handleManualStaff(dayIndex, shiftIndex, $event.target.value)"
            />
            <input
              class="schedule-board__control"
              type="text"
              :value="shift.role"
              :disabled="readonly"
              placeholder="职责：监测 / 复核 / 响应"
              @input="setShiftField(dayIndex, shiftIndex, 'role', $event.target.value)"
            />
            <input
              class="schedule-board__control"
              type="text"
              :value="shift.notes"
              :disabled="readonly"
              placeholder="班次备注"
              @input="setShiftField(dayIndex, shiftIndex, 'notes', $event.target.value)"
            />
            <button
              type="button"
              class="schedule-board__clear"
              :disabled="readonly"
              @click="clearShift(dayIndex, shiftIndex)"
            >
              清空
            </button>
            <div v-if="warningsForShift(day, shift).length" class="schedule-board__cell-warning">
              {{ warningsForShift(day, shift)[0].message }}
            </div>
          </div>
        </div>

        <label class="schedule-board__handover">
          <span>交接备注</span>
          <textarea
            :value="day.handoverNotes"
            :disabled="readonly"
            rows="2"
            placeholder="记录当天热点、预警、协同依赖"
            @input="updateDay(dayIndex, 'handoverNotes', $event.target.value)"
          />
        </label>
      </article>
    </div>
  </section>
</template>

<style scoped>
.schedule-board {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.schedule-board__pool,
.schedule-board__day {
  border: 1px solid rgba(15, 159, 110, 0.12);
  background: rgba(255, 255, 255, 0.74);
  box-shadow: 0 18px 42px rgba(15, 23, 42, 0.06);
}

.schedule-board__pool {
  position: sticky;
  top: 90px;
  padding: 14px;
  border-radius: 20px;
}

.schedule-board__pool-head,
.schedule-board__day-head,
.schedule-board__shift-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.schedule-board__pool-head span,
.schedule-board__day-head span,
.schedule-board__shift-head span,
.schedule-board__handover span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__pool-head strong {
  color: #0f9f6e;
}

.schedule-board__staff-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.schedule-board__staff {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid rgba(15, 159, 110, 0.18);
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(15, 159, 110, 0.1), rgba(59, 130, 246, 0.06));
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

.schedule-board__staff span,
.schedule-board__empty {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__warnings {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: 14px;
  padding: 12px;
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 16px;
  background: rgba(255, 251, 235, 0.82);
}

.schedule-board__warnings strong {
  color: #92400e;
  font-size: 13px;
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

.schedule-board__week {
  display: grid;
  grid-template-columns: repeat(7, minmax(180px, 1fr));
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 6px;
}

.schedule-board__day {
  min-width: 180px;
  padding: 12px;
  border-radius: 22px;
}

.schedule-board__day-head {
  margin-bottom: 10px;
}

.schedule-board__day-head strong {
  font-size: 15px;
}

.schedule-board__date {
  width: 118px;
  padding: 6px 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  background: rgba(248, 250, 252, 0.9);
  color: var(--text-primary, #1e2329);
  font-size: 12px;
}

.schedule-board__cells {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.schedule-board__cell {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px;
  border: 1px dashed rgba(15, 159, 110, 0.24);
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.74);
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.18s ease;
}

.schedule-board__cell:hover {
  border-color: rgba(15, 159, 110, 0.42);
  background: rgba(240, 253, 244, 0.78);
}

.schedule-board__cell.is-filled {
  border-style: solid;
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.11), rgba(59, 130, 246, 0.07));
}

.schedule-board__cell.has-warning {
  border-color: rgba(245, 158, 11, 0.58);
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.1);
}

.schedule-board__shift-head strong {
  font-size: 13px;
}

.schedule-board__shift-head span {
  padding: 3px 7px;
  border-radius: 999px;
  background: rgba(15, 159, 110, 0.1);
  color: #0f9f6e;
  font-weight: 700;
}

.schedule-board__time {
  margin: 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.schedule-board__control,
.schedule-board__handover textarea {
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.82);
  color: var(--text-primary, #1e2329);
  font: inherit;
  font-size: 12px;
}

.schedule-board__control {
  min-height: 32px;
  padding: 7px 9px;
}

.schedule-board__clear {
  width: fit-content;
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
  padding: 7px 8px;
  border-radius: 10px;
  background: rgba(255, 251, 235, 0.9);
  color: #92400e;
  font-size: 11px;
  line-height: 1.45;
}

.schedule-board__handover {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
}

.schedule-board__handover textarea {
  min-height: 62px;
  padding: 9px;
  resize: vertical;
}

@media (max-width: 1023px) {
  .schedule-board {
    grid-template-columns: 1fr;
  }

  .schedule-board__pool {
    position: static;
  }

  .schedule-board__staff-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
