<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElDialog } from 'element-plus'
import ActionButton from '../../ActionButton/ActionButton.vue'
import { checkDocumentVersionPreview, documentVersionContentUrl, documentVersionPreviewUrl } from '../../../services/documents/documentUpload'
import { canPreviewDocumentMediaType } from '../../../services/documents/documentPreview'
import type { ArchiveDocumentVersion } from '../../../types/documents/DocumentCenterTypes'

const props = defineProps<{
  version: Pick<ArchiveDocumentVersion, 'id' | 'filename' | 'mediaType'> | null
  businessDepartmentId?: string
  inline?: boolean
}>()
const emit = defineEmits<{ (event: 'close'): void }>()
const error = ref('')
const verifiedUrl = ref('')
const previewUrl = computed(() => props.version && canPreviewDocumentMediaType(props.version.mediaType)
  ? documentVersionPreviewUrl(props.version.id, props.businessDepartmentId) : '')
const verified = computed(() => Boolean(previewUrl.value) && verifiedUrl.value === previewUrl.value && !error.value)
const containerProps = computed(() => props.inline
  ? { 'aria-label': '文件内容', class: 'document-inline-preview' }
  : { modelValue: Boolean(props.version), title: '文件预览', width: 'min(1080px, 96vw)', appendToBody: true, destroyOnClose: true })

watch(previewUrl, async (url, _previous, onCleanup) => {
  error.value = ''
  verifiedUrl.value = ''
  const id = props.version?.id
  if (!id || !url) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    await checkDocumentVersionPreview(id, controller.signal, props.businessDepartmentId)
    if (!controller.signal.aborted && previewUrl.value === url) verifiedUrl.value = url
  } catch (failure) {
    if (!controller.signal.aborted && previewUrl.value === url) error.value = failure instanceof Error ? failure.message : '文件预览失败，请刷新后重试。'
  }
}, { immediate: true, flush: 'sync' })

function loaded(event: Event) {
  try {
    const frame = event.target as HTMLIFrameElement
    const content = frame.contentDocument
    // iframe 的 403/404 不会触发 error；同源 JSON 错误须反馈给用户。
    if (!content?.contentType.includes('json')) return
    const body = JSON.parse(content.body?.textContent || '{}') as { message?: unknown }
    error.value = typeof body.message === 'string' && body.message.trim()
      ? body.message.trim().slice(0, 300) : '文件预览失败，请刷新后重试。'
  } catch {
    // 原生 PDF 查看器可能位于扩展源，不以跨源 DOM 不可读判定预览失败。
  }
}
</script>

<template>
  <component :is="inline ? 'section' : ElDialog" v-bind="containerProps" @update:model-value="(value: boolean) => { if (!value) emit('close') }">
    <template v-if="version">
      <div class="document-preview-header">
        <strong>{{ version.filename }}</strong>
        <div class="document-preview-actions">
          <ActionButton v-if="verified" tag="a" :href="previewUrl" target="_blank" rel="noopener">新窗口打开</ActionButton>
          <ActionButton tag="a" :href="documentVersionContentUrl(version.id, businessDepartmentId)" :download="version.filename">下载</ActionButton>
          <el-button v-if="!inline" @click="emit('close')">关闭预览</el-button>
        </div>
      </div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      <iframe v-if="verified" :key="previewUrl" :src="previewUrl" title="文件内容预览" class="document-version-preview" @load="loaded" @error="error = '文件预览失败，可尝试下载后查看。'" />
      <p v-else-if="previewUrl && !error" role="status">正在核验预览权限…</p>
    </template>
  </component>
</template>

<style scoped>
.document-version-preview { display: block; width: 100%; height: min(68vh, 760px); margin-top: 12px; border: 1px solid var(--el-border-color); }
.document-inline-preview .document-version-preview { height: clamp(320px, 61vh, 780px); }
.document-preview-header, .document-preview-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.document-preview-header { justify-content: space-between; margin: 0 0 12px; overflow-wrap: anywhere; }
.document-preview-header strong { min-width: 0; }
</style>
