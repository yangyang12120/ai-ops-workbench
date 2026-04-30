<script setup>
/**
 * ToggleSwitch.vue
 * MD3 风格滑块开关 — 替代内联 toggle 实现
 *
 * 用法：<ToggleSwitch v-model="enabled" label="自动发布" />
 */
const props = defineProps({
  /** 开关状态 */
  modelValue: { type: Boolean, default: false },
  /** 标签文字 */
  label: { type: String, default: '' },
  /** 是否禁用 */
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

function toggle() {
  if (!props.disabled) {
    emit('update:modelValue', !props.modelValue)
  }
}
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="label"
    :disabled="disabled"
    class="toggle-switch"
    :class="{
      'toggle-switch--on': modelValue,
      'toggle-switch--disabled': disabled,
    }"
    @click="toggle"
  >
    <span class="toggle-switch__track">
      <span class="toggle-switch__thumb" />
    </span>
    <span v-if="label" class="toggle-switch__label">{{ label }}</span>
  </button>
</template>

<style scoped>
.toggle-switch {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2, 8px);
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  min-height: 44px; /* 触控友好 */
  user-select: none;
  font-family: inherit;
}

.toggle-switch--disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 轨道 */
.toggle-switch__track {
  position: relative;
  width: 44px;
  height: 24px;
  border-radius: var(--radius-full, 999px);
  background: var(--border-default, rgba(255,255,255,0.08));
  border: 2px solid var(--border-subtle, rgba(255,255,255,0.06));
  transition: background var(--duration-normal, 0.2s) var(--ease-standard),
              border-color var(--duration-normal, 0.2s) var(--ease-standard),
              box-shadow var(--duration-normal, 0.2s) var(--ease-standard);
  flex-shrink: 0;
}

.toggle-switch--on .toggle-switch__track {
  background: var(--brand);
  border-color: var(--brand);
  box-shadow: 0 0 12px var(--brand-glow, rgba(240,185,11,0.3));
}

/* 滑块 */
.toggle-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--text-tertiary, #848e9c);
  transition: transform var(--duration-normal, 0.2s) var(--ease-spring),
              background var(--duration-normal, 0.2s) var(--ease-standard),
              width var(--duration-normal, 0.2s) var(--ease-standard),
              height var(--duration-normal, 0.2s) var(--ease-standard);
  box-shadow: 0 1px 3px rgba(0,0,0,0.3);
}

.toggle-switch--on .toggle-switch__thumb {
  transform: translateX(20px);
  background: #fff;
  width: 18px;
  height: 18px;
  top: 1px;
  left: 1px;
}

/* 拖拽态（pressed） */
.toggle-switch:active .toggle-switch__thumb {
  width: 22px;
  height: 22px;
  top: -1px;
}
.toggle-switch--on:active .toggle-switch__thumb {
  transform: translateX(16px);
}

/* 标签 */
.toggle-switch__label {
  font-size: var(--text-sm, 12px);
  font-weight: var(--weight-medium, 500);
  color: var(--text-secondary);
  line-height: var(--leading-normal, 1.5);
}
.toggle-switch--on .toggle-switch__label {
  color: var(--brand);
}

/* 亮色模式 */
body.scene-operation .toggle-switch__track {
  background: rgba(0, 0, 0, 0.12);
  border-color: rgba(0, 0, 0, 0.1);
}
body.scene-operation .toggle-switch--on .toggle-switch__track {
  background: var(--brand);
  border-color: var(--brand);
}
body.scene-operation .toggle-switch__thumb {
  background: #fff;
  box-shadow: 0 1px 3px rgba(0,0,0,0.15);
}
</style>
