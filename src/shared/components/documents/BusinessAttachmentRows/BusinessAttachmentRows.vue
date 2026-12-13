<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ActionButton from '../../ActionButton/ActionButton.vue'
import DocumentVersionPreview from '../DocumentVersionPreview/DocumentVersionPreview.vue'
import { canPreviewDocumentMediaType } from '../../../services/documents/documentPreview'
import { formatDocumentBytes, formatDocumentUploadTime, nativeAttachmentMediaType } from '../../../services/documents/documentUpload'

interface AttachmentRow {
  id: string
  name: string
  category?: string
  documentVersionId?: string | null
  contentUrl?: string
  businessDepartmentId?: string
  byteLength?: number | null
  uploadedAt?: string | null
  mediaType?: string | null
  allowedActions?: readonly string[]
}
const props = defineProps<{ files: readonly AttachmentRow[]; label?: string; busy?: boolean }>()
const emit = defineEmits<{ download: [id: string]; preview: [id: string]; remove: [id: string]; replace: [id: string] }>()
const previewId = ref('')
const attachment = computed(() => props.files.find(row => row.id === previewId.value))
const previewVersion = computed(() => {
  const file = attachment.value
  return file?.documentVersionId ? { id: file.documentVersionId, filename: file.name, mediaType: typeFor(file) } : null
})
watch(() => attachment.value?.businessDepartmentId, (next, previous) => { if (previewId.value && previous && previous !== next) previewId.value = '' })
const typeFor = (file: AttachmentRow) => nativeAttachmentMediaType(file.name, file.mediaType)
function openPreview(row: AttachmentRow) {
  if (row.documentVersionId) previewId.value = row.id
  else emit('preview', row.id)
}
</script>

<template>
  <ul v-if="files.length" class="business-attachment-rows" :aria-label="label">
    <li v-for="file in files" :key="file.id">
      <div class="business-attachment-rows__file">
        <strong>{{ file.name }}</strong>
        <small v-if="file.category">{{ file.category }}</small>
        <small>{{ file.byteLength == null ? '大小未知' : formatDocumentBytes(file.byteLength) }} · {{ formatDocumentUploadTime(file.uploadedAt) || '上传时间未知' }}</small>
      </div>
      <div class="business-attachment-rows__actions">
        <ActionButton v-if="canPreviewDocumentMediaType(typeFor(file))" @click="openPreview(file)">预览</ActionButton>
        <small v-else>请下载后查看</small>
        <ActionButton v-if="file.contentUrl" tag="a" :href="file.contentUrl" :download="file.name" :aria-label="`下载${file.name}`">下载</ActionButton>
        <ActionButton v-else @click="emit('download', file.id)">下载</ActionButton>
        <ActionButton v-if="file.allowedActions?.includes('REPLACE')" :disabled="busy" @click="emit('replace', file.id)">替换附件</ActionButton>
        <ActionButton v-if="file.allowedActions?.includes('REMOVE')" :disabled="busy" type="danger" @click="emit('remove', file.id)">移除</ActionButton>
      </div>
    </li>
  </ul>
  <DocumentVersionPreview v-if="previewVersion" :version="previewVersion" :business-department-id="attachment?.businessDepartmentId" @close="previewId = ''" />
</template>

<style scoped>
.business-attachment-rows { display: grid; gap: 6px; list-style: none; margin: 6px 0; padding: 0; width: 100%; }
.business-attachment-rows li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; padding: 8px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.business-attachment-rows__file { min-width: 0; display: grid; gap: 2px; overflow-wrap: anywhere; }
.business-attachment-rows__actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.business-attachment-rows small { color: var(--el-text-color-secondary); }
</style>
