<script setup lang="ts">
import { externalTemplateSections } from '../../../../../shared/config/externalEntrustmentTemplate'
import { maskFinanceAccountNumber } from '../../../../../shared/mappings/financePayee'
import type { ExternalEntrustmentSubmission } from '../../../services/tender/externalEntrustments'
import { display } from '../../../components/entrustment/entrustmentPresentation'

defineProps<{ submission: ExternalEntrustmentSubmission; expanded?: boolean }>()
</script>

<template>
  <details class="external-submission entrust-detail" :open="expanded">
    <summary class="form-divider">客户原始报备</summary>
    <dl>
      <div><dt>报备人</dt><dd>{{ submission.reporterName }}</dd></div>
      <div><dt>报备人电话</dt><dd>{{ submission.reporterPhone }}</dd></div>
      <div><dt>客户填写单位</dt><dd>{{ display(submission.customerUnitName) }}</dd></div>
      <div><dt>客户填写业主</dt><dd>{{ display(submission.ownerUnitName) }}</dd></div>
      <div><dt>客户申报项目</dt><dd>{{ display(submission.projectNameSnapshot || submission.declaredProjectName) }}</dd></div>
      <div><dt>报备时间</dt><dd>{{ display(submission.submittedAt) }}</dd></div>
      <div v-if="submission.projectLocation"><dt>项目所在地</dt><dd>{{ submission.projectLocation }}</dd></div>
      <div v-if="submission.projectAmount != null"><dt>项目标的额（万元）</dt><dd>{{ submission.projectAmount }}</dd></div>
      <div v-if="submission.registrationUrl"><dt>报名网址或说明</dt><dd>{{ submission.registrationUrl }}</dd></div>
      <div v-if="submission.registrationDeadline"><dt>报名截止时间（北京时间）</dt><dd>{{ submission.registrationDeadline.replace('T', ' ') }}</dd></div>
      <div v-if="submission.openingDeadline"><dt>开标时间（北京时间）</dt><dd>{{ submission.openingDeadline.replace('T', ' ') }}</dd></div>
    </dl>
    <template v-if="submission?.template">
      <template v-for="group in externalTemplateSections" :key="group.id">
        <section v-if="group.fields.some(field => submission?.template?.fields[field.key])">
          <h4>{{ group.title }}</h4>
          <dl>
            <template v-for="field in group.fields" :key="field.key">
              <div v-if="submission.template.fields[field.key]">
                <dt>{{ field.label }}</dt>
                <dd>{{ field.key === 'bondBankNumber'
                  ? maskFinanceAccountNumber(submission.template.fields[field.key] ?? '')
                  : field.kind === 'date'
                    ? submission.template.fields[field.key]?.replace('T', ' ')
                    : submission.template.fields[field.key] }}</dd>
              </div>
            </template>
          </dl>
        </section>
      </template>
      <template v-if="submission.template.qualifications?.length">
        <h4>承揽资质</h4>
        <dl><div v-for="(item, index) in submission.template.qualifications" :key="index"><dt>{{ display(item.name) }}</dt><dd>{{ display(item.level) }}</dd></div></dl>
      </template>
      <template v-if="submission.template.costEstimates?.length">
        <h4>工程造价（万元）</h4>
        <dl><div v-for="(item, index) in submission.template.costEstimates" :key="index"><dt>{{ [item.scope, item.definition].filter(Boolean).join(' · ') || '—' }}</dt><dd>{{ display(item.amount) }}</dd></div></dl>
      </template>
    </template>
  </details>
</template>

<style scoped lang="scss" src="./ExternalEntrustmentSource.scss"></style>
