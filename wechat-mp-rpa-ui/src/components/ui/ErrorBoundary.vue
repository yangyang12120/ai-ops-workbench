<script setup>
import { onBeforeUnmount, onErrorCaptured, ref } from 'vue'

const error = ref(null)

function normalizeError(value) {
  if (value instanceof Error) return value
  if (value?.error instanceof Error) return value.error
  return new Error(String(value?.message || value || '未知错误'))
}

function onGlobalError(event) {
  error.value = normalizeError(event.detail)
}

function reloadPage() {
  window.location.reload()
}

function resetError() {
  error.value = null
}

window.addEventListener('app:error', onGlobalError)

onErrorCaptured((capturedError) => {
  error.value = normalizeError(capturedError)
  return false
})

onBeforeUnmount(() => {
  window.removeEventListener('app:error', onGlobalError)
})
</script>

<template>
  <slot v-if="!error" />
  <section v-else class="error-boundary" role="alert" aria-live="assertive">
    <div class="error-boundary__card">
      <p class="error-boundary__eyebrow">Workspace Recovery</p>
      <h1>页面模块暂时不可用</h1>
      <p class="error-boundary__copy">
        我们已经拦截到这个异常，当前页面没有继续渲染，以免影响其它数据操作。
      </p>
      <pre class="error-boundary__detail">{{ error.message }}</pre>
      <div class="error-boundary__actions">
        <button type="button" class="error-boundary__primary" @click="reloadPage">重新加载</button>
        <button type="button" class="error-boundary__secondary" @click="resetError">返回当前页</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.error-boundary {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background:
    radial-gradient(circle at 18% 20%, rgba(var(--brand-rgb), 0.12), transparent 32%),
    linear-gradient(135deg, var(--bg-base), var(--bg-panel));
}

.error-boundary__card {
  width: min(560px, 100%);
  display: grid;
  gap: 14px;
  padding: 28px;
  border: 1px solid var(--border-default);
  border-radius: 24px;
  background: var(--surface-1, rgba(255, 255, 255, 0.84));
  box-shadow: var(--shadow-xl, 0 20px 25px rgba(0, 0, 0, 0.08));
}

.error-boundary__eyebrow {
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.error-boundary h1 {
  color: var(--text-primary);
  font-size: var(--font-page-title, 24px);
  font-weight: 800;
  line-height: 1.16;
}

.error-boundary__copy {
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.7;
}

.error-boundary__detail {
  max-height: 120px;
  overflow: auto;
  padding: 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  background: var(--bg-input);
  color: var(--text-secondary);
  font-size: 12px;
  white-space: pre-wrap;
}

.error-boundary__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.error-boundary__primary,
.error-boundary__secondary {
  min-height: 38px;
  padding: 8px 16px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.error-boundary__primary {
  border: 1px solid var(--brand-border);
  background: var(--brand);
  color: #fff;
  box-shadow: 0 8px 20px rgba(var(--brand-rgb), 0.16);
}

.error-boundary__secondary {
  border: 1px solid var(--border-default);
  background: transparent;
  color: var(--text-secondary);
}

.error-boundary__primary:hover,
.error-boundary__secondary:hover {
  transform: translateY(-1px);
}
</style>
