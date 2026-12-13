<script setup lang="ts">
import { computed, inject, shallowRef, useId, ref } from 'vue'
import { acceptsBusinessFile, bindLocalFileScope } from '../../../services/documents/businessFileSelection'
import { businessAttachmentFileError } from '../../../services/documents/businessDocumentUpload'
import { businessDocumentUploadContext } from '../../../services/documents/businessDocumentUploadCoordinator'

const props = defineProps<{ accept?: string; multiple?: boolean; disabled?: boolean; buttonLabel?: string }>()
const emit = defineEmits<{ select: [files: File[]] }>()
const input = ref<HTMLInputElement>()
const chosen = shallowRef<File[]>([])
const error = ref('')
const progressId = useId()
const uploadContext = inject(businessDocumentUploadContext, undefined)
const currentBusinessUploadScope = () => uploadContext?.scope.value
let pickerScope: string | undefined
const activity = computed(() => {
  const current = uploadContext?.activity.value
  return current && chosen.value.includes(current.file) ? current : null
})
const busy = computed(() => props.disabled || Boolean(activity.value))
const percentage = computed(() => {
  const progress = activity.value?.progress
  return progress?.total ? Math.min(100, Math.floor(progress.loaded / progress.total * 100)) : null
})
function chooseFile() {
  if (busy.value) return
  pickerScope = currentBusinessUploadScope()
  input.value?.click()
}
function select(files: File[], scope: string | undefined) {
  if (!files.length || busy.value || scope !== currentBusinessUploadScope()) return
  const selected = props.multiple ? files : files.slice(0, 1)
  error.value = selected.map(file => businessAttachmentFileError(file) || (!acceptsBusinessFile(file.name, file.type, props.accept) ? '文件格式不符合本业务要求，请重新选择。' : '')).find(Boolean) || ''
  if (error.value) return
  if (scope) selected.forEach(file => bindLocalFileScope(file, scope))
  chosen.value = selected
  emit('select', selected)
}
function dropFiles(event: DragEvent) {
  select([...(event.dataTransfer?.files ?? [])], currentBusinessUploadScope())
}
function pasteFiles(event: ClipboardEvent) {
  const clipboard = event.clipboardData
  if (!clipboard) return
  const files = [...clipboard.files]
  if (!files.length) {
    for (const item of clipboard.items) {
      const file = item.kind === 'file' ? item.getAsFile() : null
      if (file) files.push(file)
    }
  }
  if (!files.length) return
  event.preventDefault()
  select(files, currentBusinessUploadScope())
}
function change(event: Event) {
  const target = event.target as HTMLInputElement
  const files = Array.from(target.files ?? [])
  target.value = ''
  select(files, pickerScope)
}
</script>
<template>
  <div class="business-file-input" role="group" aria-label="附件选档区" :aria-disabled="busy" :tabindex="busy ? undefined : 0"
    @dragover.prevent @drop.prevent="dropFiles" @paste="pasteFiles">
    <input ref="input" hidden type="file" aria-label="上传附件文件" :accept="accept" :multiple="multiple" :disabled="busy" @change="change" />
    <el-button type="primary" :disabled="busy" :aria-describedby="activity ? progressId : undefined" data-validation-focus-target @click="chooseFile">{{ activity ? '上传中…' : (buttonLabel || '+ 上传附件') }}</el-button>
    <small v-if="!activity">可将文件拖到此处，或点击此区域后粘贴文件</small>
    <div v-if="activity" class="business-file-input__progress">
      <progress :value="percentage ?? undefined" max="100" :aria-labelledby="progressId" />
      <small :id="progressId" role="status">{{ percentage === 100 ? `文件 ${activity.file.name} 已发送，正在关联（100%）` : `正在上传 ${activity.file.name}${percentage === null ? '' : `（${percentage}%）`}` }}</small>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
<style scoped>
.business-file-input { display: grid; justify-items: start; gap: 6px; min-width: 0; border: 1px dashed var(--el-border-color); border-radius: 8px; padding: 12px; }
.business-file-input:focus-visible { outline: 2px solid var(--el-color-primary); }
.business-file-input__progress { width: min(100%, 360px); min-width: 180px; }
.business-file-input__progress progress { width: 100%; accent-color: var(--el-color-primary); }
.business-file-input small { overflow-wrap: anywhere; color: var(--el-text-color-secondary); }
.business-file-input p { margin: 0; color: var(--el-color-danger); }
</style>
