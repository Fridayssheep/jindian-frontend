<script setup lang="ts">
import { financeDocumentAccept } from '../../../config/documentFormats'
import type { BusinessAttachmentFile } from '../../../services/documents/businessFileSelection'

import BusinessAttachmentRows from '../../documents/BusinessAttachmentRows/BusinessAttachmentRows.vue'
import type { FinanceAttachmentDisplayRow } from '../../../types/finance/FinanceDocumentEvidence'
import BusinessFileInput from '../../documents/BusinessFileInput/BusinessFileInput.vue'
import { canPreviewDocumentFilename } from '../../../services/documents/documentPreview'
import ActionButton from '../../ActionButton/ActionButton.vue'
import { useId } from 'vue'
withDefaults(defineProps<{
  files?: readonly BusinessAttachmentFile[]
  attachments?: readonly FinanceAttachmentDisplayRow[]
  existingCount?: number; uploadedCount?: number; editable?: boolean; busy?: boolean; multiple?: boolean
  inputLabel?: string; accept?: string; hint?: string; emptyText?: string
  error?: string; validationField?: string
}>(), { files: () => [], attachments: () => [], editable: true, inputLabel: '+ 上传附件', accept: financeDocumentAccept, validationField: 'receipts' })
const errorId = useId()
const emit = defineEmits<{ select: [files: BusinessAttachmentFile[]]; removePending: [index: number]; preview: [id: string]; download: [id: string]; remove: [id: string]; replace: [id: string] }>()
function canViewPending(file: BusinessAttachmentFile) {
  return canPreviewDocumentFilename(file.name) && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)
}

/** 仅限已支持的预览类型打开本地对象地址，其余文件直接下载。 */
function viewPending(file: BusinessAttachmentFile) {
  const url = URL.createObjectURL(file)
  const opened = canViewPending(file) ? window.open(url, '_blank') : null
  if (opened) opened.opener = null
  else {
    const link = document.createElement('a')
    link.href = url; link.download = file.name; link.click()
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
</script>
<template>
  <div class="finance-registration-attachments" :class="{ 'is-error': error }" :data-validation-error="!!error" :data-validation-field="validationField" data-testid="shared-finance-registration-attachments">
    <p v-if="hint" class="attachment-hint">{{ hint }}</p>
    <BusinessAttachmentRows :files="attachments" :busy="busy" label="已上传附件" @preview="emit('preview', $event)" @download="emit('download', $event)" @remove="emit('remove', $event)" @replace="emit('replace', $event)" />
    <p v-if="existingCount && !attachments.length" class="attachment-hint">已有 {{ existingCount }} 个附件，可在记录详情中查看或下载。</p>
    <BusinessFileInput v-if="editable" :disabled="busy" :accept="accept" :multiple="multiple" :button-label="inputLabel" @select="emit('select', $event)" />
    <p v-if="error" :id="errorId" class="attachment-error" role="alert">{{ error }}</p>
    <div v-for="(file, index) in files" :key="`${file.name}-${index}`" class="attachment-row">
      <span>{{ file.name }}</span>
      <div class="attachment-actions">
        <ActionButton @click="viewPending(file)">{{ canViewPending(file) ? '查看' : '下载' }}</ActionButton>
        <ActionButton v-if="editable" :disabled="busy" type="danger" @click="emit('removePending', index)">移除</ActionButton>
      </div>
    </div>
    <p v-if="uploadedCount" class="attachment-hint">本次已上传 {{ uploadedCount }} 份附件</p>
    <p v-if="emptyText && !attachments.length && !existingCount && !files.length" class="attachment-hint">{{ emptyText }}</p>
  </div>
</template>
<style scoped lang="scss" src="./FinanceRegistrationAttachments.scss"></style>
