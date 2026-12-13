<script setup lang="ts">
import BusinessAttachmentRows from '../../documents/BusinessAttachmentRows/BusinessAttachmentRows.vue'
import { documentVersionContentUrl } from '../../../services/documents/documentUpload'
import type { FinanceAttachmentDisplayMetadata } from '../../../types/finance/FinanceDocumentEvidence'
import { computed } from 'vue'

const props = defineProps<{
  attachments: (FinanceAttachmentDisplayMetadata & { attachmentId: string; filename: string; attachmentType: string; documentVersionId?: string })[]
  businessDepartmentId?: string
  loading: boolean
  error?: string
  awaitingSupplement?: boolean
}>()
const invoices = computed(() => props.attachments.filter(item => item.attachmentType === 'INVOICE').map(item => ({
  ...item, id: item.attachmentId, name: item.filename, businessDepartmentId: props.businessDepartmentId,
  contentUrl: item.documentVersionId ? documentVersionContentUrl(item.documentVersionId, props.businessDepartmentId) : undefined,
})))
const emit = defineEmits<{ open: [attachmentId: string]; retry: []; remove: [id: string]; replace: [id: string] }>()
</script>

<template>
  <section class="finance-invoice-attachments" data-testid="shared-invoice-attachments">
    <p v-if="awaitingSupplement" class="finance-invoice-hint">本笔付款或委托履行已确认。补票退回仍待补票，审核通过后完成本单，保留原资金事实。</p>
    <p v-if="loading" role="status">正在读取发票/票据…</p>
    <div v-else-if="error" role="alert"><el-alert title="发票/票据读取失败，请重试。" type="error" :closable="false" /><el-button @click="emit('retry')">重新读取票据</el-button></div>
    <template v-else>
      <p v-if="!invoices.length" class="finance-invoice-hint">尚无可审核的发票/票据，请先补充票据；付款凭证不能代替票据。</p>
      <BusinessAttachmentRows :files="invoices" label="发票和票据" @download="emit('open', $event)" @remove="emit('remove', $event)" @replace="emit('replace', $event)" />
    </template>
  </section>
</template>

<style scoped lang="scss" src="./FinanceInvoiceAttachments.scss"></style>
