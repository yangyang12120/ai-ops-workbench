<script setup>
/**
 * FormField.vue
 * 统一表单字段包装器 — MD3 风格
 *
 * 用法：<FormField label="名称" required hint="2-20字" :error="errMsg">
 *         <input class="glass-input" v-model="val" />
 *       </FormField>
 */
const props = defineProps({
  /** 字段标签 */
  label: { type: String, default: '' },
  /** 错误提示 */
  error: { type: String, default: '' },
  /** 是否必填（显示红色 *） */
  required: { type: Boolean, default: false },
  /** 是否禁用 */
  disabled: { type: Boolean, default: false },
  /** 帮助文本 */
  hint: { type: String, default: '' },
})
</script>

<template>
  <label class="form-field" :class="{ 'form-field--error': error, 'form-field--disabled': disabled }">
    <span v-if="label" class="form-field__label">
      {{ label }}
      <span v-if="required" class="form-field__required">*</span>
      <span v-if="hint" class="form-field__hint">{{ hint }}</span>
    </span>
    <div class="form-field__control">
      <slot />
    </div>
    <Transition name="field-error">
      <span v-if="error" class="form-field__error">{{ error }}</span>
    </Transition>
  </label>
</template>

<style scoped>
.form-field {
  display: block;
  margin-bottom: var(--space-4, 16px);
}
.form-field--disabled {
  opacity: 0.5;
  pointer-events: none;
}

.form-field__label {
  display: flex;
  align-items: baseline;
  gap: var(--space-2, 8px);
  font-size: var(--text-sm, 12px);
  font-weight: var(--weight-semibold, 600);
  color: var(--text-secondary);
  margin-bottom: var(--space-1, 4px);
  letter-spacing: 0.02em;
}

.form-field__required {
  color: var(--color-danger);
  font-weight: var(--weight-bold, 700);
}

.form-field__hint {
  font-weight: var(--weight-normal, 400);
  color: var(--text-tertiary);
  font-size: var(--text-xs, 11px);
}

.form-field__control {
  position: relative;
}

.form-field__error {
  display: block;
  font-size: var(--text-xs, 11px);
  font-weight: var(--weight-medium, 500);
  color: var(--color-danger);
  margin-top: var(--space-1, 4px);
  padding-left: 2px;
}

.form-field--error :deep(.glass-input) {
  border-color: var(--color-danger) !important;
  box-shadow: 0 0 0 3px var(--color-danger-dim) !important;
}

/* 错误提示过渡动画 */
.field-error-enter-active {
  transition: opacity var(--duration-short, 0.15s) var(--ease-standard-dec),
              transform var(--duration-short, 0.15s) var(--ease-standard-dec);
}
.field-error-leave-active {
  transition: opacity var(--duration-short-dec, 0.1s) var(--ease-standard-acc),
              transform var(--duration-short-dec, 0.1s) var(--ease-standard-acc);
}
.field-error-enter-from {
  opacity: 0;
  transform: translateY(-4px);
}
.field-error-leave-to {
  opacity: 0;
  transform: translateY(-2px);
}
</style>
