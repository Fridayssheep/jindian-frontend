<script setup lang="ts">
import type {
  FinanceMappedCashPlan,
  FinanceRelationshipMapping,
  FinanceRelationshipPlanPreview,
} from '../../../../shared/mappings/FinanceRelationshipMapping'
import './FinanceRelationshipMappingSummary.scss'

const props = defineProps<{
  mapping?: FinanceRelationshipMapping
  relationshipPlan?: FinanceRelationshipPlanPreview
  cashPlan?: FinanceMappedCashPlan
  amountLabel?: string
  amount?: number | null
}>()

const roleNames: Record<string, string> = {
  CURRENT_SUBJECT: '投标部',
  CUSTOMER: '客户',
  OWNER: '业主单位',
  AGENT: '承揽方／品牌公司',
  SOURCE_PAYMENT_COUNTERPARTY: '原付款责任方',
  TRUSTOR: '委托方',
  TRUSTEE: '受托方',
  EMPLOYEE: '员工',
  SETTLEMENT_SOURCE_COUNTERPARTY: '结算来源责任方',
  PENDING: '待确认',
  REGISTRATION_INPUT: '本次登记填写对象',
}

function roleName(role?: string) {
  return role ? roleNames[role] || role : '待解析'
}

function money(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '待读取'
}

function planModeName(mode?: FinanceRelationshipMapping['relationshipPlan']['mode']) {
  if (mode === 'MATERIALIZE') return '责任确认完成后建立'
  if (mode === 'FROM_SETTLEMENT_RESULT') return '复用已确认结算结果'
  if (mode === 'REUSE_SOURCE') return '复用原业务来源'
  if (mode === 'NONE') return '不建立主体间往来'
  if (mode === 'PENDING') return '待业务规则确认'
  return '尚未解析'
}

function cashConfirmationName(value?: FinanceMappedCashPlan['confirmedAt']) {
  if (value === 'ACTUAL_PAYMENT_CONFIRMATION') return '实际付款确认时'
  if (value === 'ACTUAL_RECEIPT_CONFIRMATION') return '实际到账确认时'
  if (value === 'ACTUAL_SETTLEMENT_CASH_CONFIRMATION') return '实际结算收付确认时'
  return '确认节点待定'
}

function ledgerName(role?: string) {
  if (role === 'CURRENT_SUBJECT') return '投标部账簿'
  return `${roleName(role)}账簿`
}
</script>

<template>
  <section v-if="props.mapping" class="finance-mapping-summary" aria-label="财务规则映射预览">
    <header class="finance-mapping-summary__header">
      <strong>{{ props.mapping.taskLabel }}</strong>
      <span :class="`is-${props.mapping.status.toLowerCase()}`">
        {{ props.mapping.status === 'CONFIRMED' ? '规则已确认' : props.mapping.status === 'PROVISIONAL' ? '暂定规则' : '待裁定' }}
      </span>
    </header>
    <p class="finance-mapping-summary__description">{{ props.mapping.registrationLabel }}</p>

    <div class="finance-mapping-summary__facts">
      <div>
        <span>实际资金方向</span>
        <strong v-if="props.cashPlan?.payer && props.cashPlan?.payee">{{ props.cashPlan.payer.name }} → {{ props.cashPlan.payee.name }}</strong>
        <strong v-else>{{ roleName(props.mapping.cashPlan.payerRole) }} → {{ roleName(props.mapping.cashPlan.payeeRole) }}</strong>
      </div>
      <div>
        <span>银行账号主体</span>
        <strong>{{ props.cashPlan?.accountSubject?.name || (props.cashPlan?.accountSubjectRole === 'NOT_APPLICABLE' ? '本次登记不采集' : roleName(props.cashPlan?.accountSubjectRole)) }}</strong>
      </div>
      <div>
        <span>现金事件</span>
        <strong>{{ props.mapping.cashPlan.eventCreation === 'EXTERNAL_LEDGER_ONLY' ? `${ledgerName(props.mapping.cashPlan.eventLedgerRole)}记录；投标部不创建` : `${ledgerName(props.mapping.cashPlan.eventLedgerRole)}在${cashConfirmationName(props.mapping.cashPlan.confirmedAt)}记录` }}</strong>
      </div>
      <div>
        <span>往来计划</span>
        <strong>{{ planModeName(props.mapping.relationshipPlan.mode) }}</strong>
      </div>
      <div v-if="props.amountLabel" class="is-amount">
        <span>{{ props.amountLabel }}</span>
        <strong>¥ {{ money(props.amount) }}</strong>
      </div>
    </div>

    <div class="finance-mapping-summary__relationships">
      <strong>往来责任预览</strong>
      <ul v-if="props.relationshipPlan?.obligations.length">
        <li v-for="obligation in props.relationshipPlan.obligations" :key="obligation.responsibilityCode">
          <span>{{ obligation.label }}</span>
          <strong>{{ obligation.relationshipSnapshot.creditorName }} → {{ obligation.relationshipSnapshot.debtorName }}</strong>
          <small>责任金额 ¥ {{ money(obligation.amount) }}<template v-if="obligation.relationshipSnapshot.sharedAmountReference">；共用{{ obligation.relationshipSnapshot.sharedAmountReference.label }}</template></small>
        </li>
      </ul>
      <p v-else-if="props.mapping.relationshipPlan.mode === 'NONE'">本类型只按实际付款确认记录现金事件，不建立主体间往来。</p>
      <p v-else-if="props.mapping.relationshipPlan.mode === 'REUSE_SOURCE'">沿用原保证金支付来源中的责任，不新建或重复记本金。</p>
      <p v-else-if="props.mapping.relationshipPlan.mode === 'PENDING'">当前路线没有已确认的责任计划，只能按页面提示保存草稿。</p>
      <p v-else-if="props.relationshipPlan?.ready">本次映射没有需要新增的往来责任。</p>
      <p v-else>责任主体或金额尚未完整解析。</p>
      <ul v-if="props.relationshipPlan?.issues.length" class="finance-mapping-summary__issues">
        <li v-for="issue in props.relationshipPlan.issues" :key="issue">{{ issue }}</li>
      </ul>
    </div>
  </section>
</template>
