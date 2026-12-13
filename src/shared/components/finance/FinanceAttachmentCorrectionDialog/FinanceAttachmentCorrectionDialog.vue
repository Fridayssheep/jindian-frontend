<script setup lang="ts">
import type { FinanceAttachmentCorrection } from '../../../composable/finance/useFinanceAttachmentCorrection'
import { financeDocumentAccept } from '../../../config/documentFormats'
import BusinessFileInput from '../../documents/BusinessFileInput/BusinessFileInput.vue'

defineProps<{ model: FinanceAttachmentCorrection }>()
</script>

<template>
  <el-dialog :model-value="Boolean(model.view.value)" :title="model.view.value?.action === 'REPLACE' ? '替换附件' : '移除附件'"
    width="min(510px, calc(100vw - 32px))" append-to-body destroy-on-close
    :show-close="!model.view.value?.busy" :close-on-click-modal="!model.view.value?.busy" :close-on-press-escape="!model.view.value?.busy"
    @update:model-value="(open: boolean) => { if (!open) model.close() }">
    <template v-if="model.view.value">
      <p>当前附件：<strong>{{ model.view.value.filename }}</strong></p>
      <template v-if="model.view.value.action === 'REPLACE'">
        <p>成功上传后，新文件会替换本单据上的原附件。</p>
        <BusinessFileInput :accept="financeDocumentAccept" :disabled="model.view.value.busy" button-label="选择替换文件" @select="files => { if (files[0]) model.pick(files[0]) }" />
        <p v-if="model.view.value.fileName">{{ model.view.value.fileName }}</p>
      </template>
      <p v-else>本单据将不再使用这份附件，原有关联记录仍会保留。</p>
      <el-alert v-if="model.view.value.error" :title="model.view.value.error" type="error" :closable="false" />
    </template>
    <template v-if="model.view.value" #footer>
      <el-button :disabled="model.view.value.busy" @click="model.close()">取消</el-button>
      <el-button :type="model.view.value.action === 'REMOVE' ? 'danger' : 'primary'" :loading="model.view.value.busy"
        :disabled="model.view.value.blocked || (model.view.value.action === 'REPLACE' && !model.view.value.fileName)" @click="model.submit()">
        {{ model.view.value.action === 'REPLACE' ? '确认替换' : '确认移除' }}
      </el-button>
    </template>
  </el-dialog>
</template>
