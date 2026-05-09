<script setup>
/**
 * DocEditorInline.vue
 * 可内嵌引用的轻量富文本编辑器（供 AI 流程引擎 / 危机雷达 / 看板等页面复用）
 *
 * Props:
 *  - modelValue: string (HTML 内容，v-model 双向绑定)
 *  - docId: string (可选，指定文档 ID 时从后端加载 + 自动保存)
 *  - placeholder: string (占位提示文字)
 *  - readonly: boolean (只读模式)
 *  - minimal: boolean (极简模式，只保留基础格式工具栏)
 *  - maxHeight: string (编辑区最大高度，如 '400px')
 *
 * Events:
 *  - update:modelValue (v-model)
 *  - save (保存完成时触发)
 */
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import Highlight from '@tiptap/extension-highlight'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'

const props = defineProps({
  modelValue: { type: String, default: '' },
  docId: { type: String, default: null },
  placeholder: { type: String, default: '开始输入...' },
  readonly: { type: Boolean, default: false },
  minimal: { type: Boolean, default: false },
  maxHeight: { type: String, default: '500px' },
})

const emit = defineEmits(['update:modelValue', 'save'])

const saving = ref(false)

const editor = useEditor({
  content: props.modelValue,
  editable: !props.readonly,
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
    }),
    Placeholder.configure({ placeholder: props.placeholder }),
    Underline,
    Highlight.configure({ multicolor: true }),
    TaskList,
    TaskItem.configure({ nested: true }),
  ],
  onUpdate: ({ editor }) => {
    emit('update:modelValue', editor.getHTML())
    debounceSave()
  },
})

// ── 防抖保存（仅 docId 模式） ──
let saveTimer = null
function debounceSave() {
  if (!props.docId) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(saveContent, 2000)
}

async function saveContent() {
  if (!editor.value || !props.docId) return
  saving.value = true
  try {
    const html = editor.value.getHTML()
    const text = editor.value.getText()
    await fetch(`/api/feishu/docs/${encodeURIComponent(props.docId)}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html, text }),
    })
    emit('save', { html, text })
  } catch (e) {
    console.error('[DocEditorInline] save failed:', e)
  } finally {
    saving.value = false
  }
}

// ── 加载文档内容（docId 模式） ──
async function loadContent() {
  if (!props.docId || !editor.value) return
  try {
    const res = await fetch(`/api/feishu/docs/${encodeURIComponent(props.docId)}/content`)
    if (res.ok) {
      const json = await res.json()
      const html = json?.html || json?.content || ''
      editor.value.commands.setContent(html)
      emit('update:modelValue', html)
    }
  } catch (e) {
    console.error('[DocEditorInline] loadContent failed:', e)
  }
}

// ── 外部 modelValue 变更时同步 ──
watch(() => props.modelValue, (val) => {
  if (editor.value && val !== editor.value.getHTML()) {
    editor.value.commands.setContent(val || '')
  }
})

// ── docId 变更时重新加载 ──
watch(() => props.docId, (val) => {
  if (val) loadContent()
})

// ── 手动保存 ──
function manualSave() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  saveContent()
}

onMounted(() => {
  if (props.docId) loadContent()
})

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer)
})

defineExpose({ manualSave, editor })
</script>

<template>
  <div class="inline-editor" :class="{ 'inline-editor--readonly': readonly }">
    <!-- 工具栏 -->
    <div v-if="!readonly && !minimal" class="inline-editor__toolbar">
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('bold') }"
        @click="editor?.chain().focus().toggleBold().run()"
      ><b>B</b></button>
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('italic') }"
        @click="editor?.chain().focus().toggleItalic().run()"
      ><i>I</i></button>
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('underline') }"
        @click="editor?.chain().focus().toggleUnderline().run()"
      ><u>U</u></button>
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('heading', { level: 2 }) }"
        @click="editor?.chain().focus().toggleHeading({ level: 2 }).run()"
      >H2</button>
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('bulletList') }"
        @click="editor?.chain().focus().toggleBulletList().run()"
      >•≡</button>
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('taskList') }"
        @click="editor?.chain().focus().toggleTaskList().run()"
      >☑</button>
      <button
        class="inline-editor__btn"
        :class="{ 'inline-editor__btn--active': editor?.isActive('blockquote') }"
        @click="editor?.chain().focus().toggleBlockquote().run()"
      >❝</button>
      <div v-if="docId" class="inline-editor__save-info">
        <span v-if="saving" class="inline-editor__saving">
          <svg class="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          保存中
        </span>
        <button v-else class="inline-editor__save-btn" @click="manualSave">保存</button>
      </div>
    </div>

    <!-- 编辑区 -->
    <div class="inline-editor__body" :style="{ maxHeight }">
      <EditorContent :editor="editor" class="inline-editor__content" />
    </div>
  </div>
</template>

<style scoped>
.inline-editor {
  border: 1px solid rgba(0, 0, 0, 0.1);
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}
.inline-editor--readonly {
  border-color: transparent;
  background: #fafbfc;
}

.inline-editor__toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 10px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  background: #fafbfc;
}

.inline-editor__btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 24px;
  border-radius: 4px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.1s;
  font-family: inherit;
}
.inline-editor__btn:hover {
  background: rgba(0, 0, 0, 0.06);
  color: var(--text-primary);
}
.inline-editor__btn--active {
  background: rgba(14, 203, 129, 0.1);
  color: var(--color-success);
}

.inline-editor__save-info {
  margin-left: auto;
}

.inline-editor__saving {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--color-success);
}

.inline-editor__save-btn {
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 600;
  border: none;
  border-radius: 4px;
  background: rgba(14, 203, 129, 0.08);
  color: var(--color-success);
  cursor: pointer;
  transition: all 0.12s;
}
.inline-editor__save-btn:hover {
  background: var(--color-success);
  color: #fff;
}

.inline-editor__body {
  overflow-y: auto;
}

.inline-editor__content {
  padding: 12px 16px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-primary);
}

/* TipTap 基础样式 */
.inline-editor__content :deep(.tiptap) { outline: none; }
.inline-editor__content :deep(.tiptap p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  color: #c0c4cc;
  pointer-events: none;
  height: 0;
}
.inline-editor__content :deep(.tiptap h2) {
  font-size: 17px; font-weight: 700; margin: 8px 0 4px; color: var(--text-primary);
}
.inline-editor__content :deep(.tiptap p) { margin: 0 0 4px; }
.inline-editor__content :deep(.tiptap ul),
.inline-editor__content :deep(.tiptap ol) { padding-left: 18px; margin: 4px 0; }
.inline-editor__content :deep(.tiptap blockquote) {
  border-left: 3px solid var(--color-success); padding-left: 12px; color: var(--text-secondary); font-style: italic; margin: 4px 0;
}
.inline-editor__content :deep(.tiptap a) { color: var(--color-success); text-decoration: underline; }
.inline-editor__content :deep(.tiptap mark) {
  background: rgba(240, 185, 11, 0.25); border-radius: 2px; padding: 0 2px;
}
</style>
