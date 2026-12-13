<script setup lang="ts">
import BusinessAttachmentRows from '../../documents/BusinessAttachmentRows/BusinessAttachmentRows.vue'
import { documentVersionContentUrl } from '../../../services/documents/documentUpload'
import { computed } from 'vue'
import type { FinanceRecordDetailProps } from '../../../types/finance/FinanceRecordDetailTypes'

const props = withDefaults(defineProps<FinanceRecordDetailProps>(), {
  returnReason: '',
  showAttachments: false,
  attachments: () => [],
  attachmentsLoading: false,
  attachmentError: '',
  events: () => [],
  eventsTitle: '办理记录', eventsEmptyText: '暂无办理记录',
})

const documentRows = computed(() => props.attachments.map(item => ({
  ...item, id: item.attachmentId, name: item.filename, businessDepartmentId: props.businessDepartmentId,
  contentUrl: item.documentVersionId ? documentVersionContentUrl(item.documentVersionId, props.businessDepartmentId) : undefined,
})))
const emit = defineEmits<{
  openAttachment: [attachmentId: string, action: 'preview' | 'download']
  removeAttachment: [attachmentId: string]
  replaceAttachment: [attachmentId: string]
}>()

</script>

<template>
  <div class="finance-record-detail" data-testid="shared-finance-record-detail">
    <header class="finance-record-detail__header">
      <div class="finance-record-detail__identity">
        <span>{{ recordType }}</span>
        <div class="finance-record-detail__title-row">
          <h2>{{ recordNumber }}</h2>
          <el-tag :type="statusTone" effect="light">{{ statusLabel }}</el-tag>
        </div>
      </div>
      <div class="finance-record-detail__amount">
        <span>{{ amountLabel }}</span>
        <strong>¥{{ amount }}</strong>
      </div>
    </header>

    <section v-for="section in sections" :key="section.title" class="finance-record-detail__section">
      <h3>{{ section.title }}</h3>
      <dl v-if="section.fields?.length" class="finance-record-detail__fields">
        <div
          v-for="field in section.fields"
          :key="`${section.title}-${field.label}`"
          :class="{ 'finance-record-detail__field--wide': field.wide }"
          class="finance-record-detail__field"
        >
          <dt>{{ field.label }}</dt>
          <dd>{{ field.value || '—' }}</dd>
        </div>
      </dl>
      <el-table v-if="section.columns?.length && section.rows?.length" :data="section.rows" size="small" class="finance-record-detail__table">
        <el-table-column
          v-for="column in section.columns"
          :key="column.key"
          :prop="column.key"
          :label="column.label"
          :min-width="column.minWidth"
          :align="column.align || 'left'"
          show-overflow-tooltip
        />
      </el-table>
    </section>

    <div v-if="$slots.supplement" class="finance-record-detail__supplement"><slot name="supplement" /></div>

    <section v-if="showAttachments" class="finance-record-detail__section">
      <h3>票据与凭证</h3>
      <div v-if="attachmentsLoading" class="finance-record-detail__state">正在加载附件</div>
      <el-alert v-else-if="attachmentError" :title="attachmentError" type="error" :closable="false" />
      <BusinessAttachmentRows v-else-if="attachments.length" :files="documentRows" label="票据与凭证"
        @preview="emit('openAttachment', $event, 'preview')" @download="emit('openAttachment', $event, 'download')"
        @remove="emit('removeAttachment', $event)" @replace="emit('replaceAttachment', $event)" />
      <p v-else class="finance-record-detail__state">未上传票据或凭证</p>
    </section>

    <section v-if="showEvents || events.length" class="finance-record-detail__section">
      <h3>{{ eventsTitle }}</h3>
      <p v-if="eventsLoading">正在加载办理记录…</p>
      <el-alert v-else-if="eventsError" :title="eventsError" type="error" :closable="false" />
      <ol v-else-if="events.length" class="finance-record-detail__events">
        <li v-for="event in events" :key="event.key">
          <span class="finance-record-detail__event-dot" />
          <div class="finance-record-detail__event-content">
            <div class="finance-record-detail__event-heading">
              <strong>{{ event.title }}</strong>
              <time>{{ event.occurredAt }}</time>
            </div>
            <span>{{ event.actor }}</span>
            <p v-if="event.detail">{{ event.detail }}</p>
          </div>
        </li>
      </ol>
      <el-empty v-else :description="eventsEmptyText" />
    </section>

    <section v-if="returnReason" class="finance-record-detail__return">
      <h3>退回原因</h3>
      <p>{{ returnReason }}</p>
    </section>
  </div>
</template>

<style scoped lang="scss" src="./FinanceRecordDetail.scss"></style>
