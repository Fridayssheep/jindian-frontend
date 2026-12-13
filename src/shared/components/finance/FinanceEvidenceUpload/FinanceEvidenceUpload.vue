<script setup lang="ts">
import { financeDocumentAccept } from '../../../config/documentFormats'
import type { BusinessAttachmentFile } from '../../../services/documents/businessFileSelection'

import ActionButton from '../../ActionButton/ActionButton.vue'
import BusinessFileInput from '../../documents/BusinessFileInput/BusinessFileInput.vue'
withDefaults(defineProps<{ busy?: boolean; filename?: string; error?: string; buttonLabel?: string; retry?: boolean }>(), { busy: false, filename: '', error: '' })
const emit = defineEmits<{ select: [file: BusinessAttachmentFile]; retry: [] }>()
</script>
<template>
  <el-form @submit.prevent><el-form-item :error="error" data-validation-field="upload.file">
    <div class="finance-evidence-upload">
      <BusinessFileInput :disabled="busy" :accept="financeDocumentAccept" :button-label="buttonLabel" @select="files => { if (files[0]) emit('select', files[0]) }" />
      <small v-if="!busy && filename">{{ filename }}</small>
      <ActionButton v-if="retry && filename && !busy" @click="emit('retry')">重新上传并关联</ActionButton>
    </div>
  </el-form-item></el-form>
</template>
<style scoped lang="scss" src="./FinanceEvidenceUpload.scss"></style>
