<script setup lang="ts" generic="Line extends PaymentRequestFeeLine">
import type { FormFieldErrors } from '../../../../composable/useFormSubmitValidation'
import { nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId } from 'vue'
import FinanceFeeLinesTable from './FinanceFeeLinesTable/FinanceFeeLinesTable.vue'
import { paymentRequestTotal } from '../../../../composable/finance/usePaymentRequestForm'
import type { PaymentRequestFeeOptions, PaymentRequestFeeLine } from '../../../../types/finance/PaymentRequestFormTypes'
withDefaults(defineProps<{
  lines: Line[]
  fieldErrors?: FormFieldErrors
  feeOptions?: PaymentRequestFeeOptions
  showAdd?: boolean
  addLabel?: string
}>(), { showAdd: true, addLabel: '＋ 新增款项明细' })
const emit = defineEmits<{
  updateLine: [index: number, patch: Partial<Pick<Line, 'remark' | 'amount'>>]
  remove: [index: number]
  add: []
}>()
const tableRoot = ref<HTMLElement>()
const overflowing = ref(false)
const scrollHintId = `fee-scroll-${useId()}`
let resizeObserver: ResizeObserver | undefined
let frame = 0
const observed = new WeakSet<Element>()
function scroller() {
  return tableRoot.value?.querySelector<HTMLElement>('.el-table__body-wrapper .el-scrollbar__wrap') || tableRoot.value
}
function measureOverflow() {
  const viewport = scroller()
  overflowing.value = Boolean(viewport && viewport.scrollWidth > viewport.clientWidth + 1)
  for (const element of [tableRoot.value, viewport, tableRoot.value?.querySelector('.el-table__body')]) {
    if (element && !observed.has(element)) { resizeObserver?.observe(element); observed.add(element) }
  }
}
function scheduleMeasure() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(measureOverflow)
}
function scrollTable(event: KeyboardEvent) {
  if (event.target !== tableRoot.value || !overflowing.value) return
  const viewport = scroller()
  if (!viewport) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    viewport.scrollBy({ left: event.key === 'ArrowRight' ? 120 : -120 })
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    viewport.scrollTo({ left: event.key === 'Home' ? 0 : viewport.scrollWidth })
  }
}
onMounted(() => { resizeObserver = new ResizeObserver(scheduleMeasure); void nextTick(scheduleMeasure) })
onUpdated(scheduleMeasure)
onBeforeUnmount(() => { cancelAnimationFrame(frame); resizeObserver?.disconnect() })
</script>
<template>
  <div class="payment-fee-editor" data-testid="shared-payment-fee-editor">
    <div class="prototype-detail-title">费用明细</div>
    <slot name="controls" />
    <p v-if="overflowing" :id="scrollHintId" class="payment-fee-editor__scroll-hint">左右滑动查看完整明细；聚焦表格后可用左右方向键滚动。</p>
    <div ref="tableRoot" class="payment-fee-editor__table" :tabindex="overflowing || !!fieldErrors?.feeLines ? 0 : undefined" :role="overflowing ? 'region' : undefined" :aria-label="overflowing ? '费用明细横向滚动区' : undefined" :aria-describedby="overflowing ? scrollHintId : undefined" :data-validation-error="!!fieldErrors?.feeLines" data-validation-field="feeLines" @keydown="scrollTable">
      <FinanceFeeLinesTable :field-errors="fieldErrors" :lines="lines" remark-label="说明备注（选填）" remark-placeholder="说明备注（选填）" amount-label="款项金额（元）" v-bind="feeOptions"
        @update-line="(index, patch) => emit('updateLine', index, patch)" @remove="emit('remove', $event)">
        <template v-if="$slots['before-remark']" #before-remark><slot name="before-remark" /></template>
        <template v-if="$slots['before-amount']" #before-amount><slot name="before-amount" /></template>
        <template v-if="$slots.amount" #amount="{ row, index }"><slot name="amount" :row="row" :index="index" /></template>
      </FinanceFeeLinesTable>
      <p v-if="fieldErrors?.feeLines" class="payment-fee-editor__error">{{ fieldErrors.feeLines }}</p>
      <el-button v-if="showAdd" class="prototype-add-expense" data-validation-focus-target @click="emit('add')">{{ addLabel }}</el-button>
    </div>
    <div class="real-finance-detail-total prototype-total">明细金额合计 ¥ {{ paymentRequestTotal(lines).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}</div>
  </div>
</template>
<style scoped lang="scss" src="./PaymentRequestFeeEditor.scss"></style>
