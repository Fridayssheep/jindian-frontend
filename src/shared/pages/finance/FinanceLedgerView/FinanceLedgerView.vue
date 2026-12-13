<script setup lang="ts">
import ActionButton from '../../../components/ActionButton/ActionButton.vue'
import type { FinanceLedgerColumnViewModel, FinanceLedgerSummaryCardViewModel } from '../../../types/finance/FinanceModels'
import TableRowActions from '../../../components/TableRowActions/TableRowActions.vue'

withDefaults(defineProps<{
  title: string
  rows: unknown[]
  columns: FinanceLedgerColumnViewModel[]
  summaryCards?: FinanceLedgerSummaryCardViewModel[]
  summaryLabel?: string
  state: 'loading' | 'error' | 'ready'
  error?: string
  retryable?: boolean
  emptyText?: string
  rowKey?: string
  total?: number
  page: number
  pageSize: number
  loading?: boolean
}>(), { summaryCards: () => [], summaryLabel: '当前筛选结果汇总', emptyText: '当前范围内暂无财务记录。', rowKey: 'id', total: 0, loading: false, retryable: true })
const emit = defineEmits<{
  retry: []
  page: [value: number]
  'update:pageSize': [value: number]
  open: [row: unknown]
}>()

function cellValue(row: unknown, key: string): unknown {
  if (!row || typeof row !== 'object') return undefined
  return Reflect.get(row, key)
}
function textValue(value: unknown): string | number {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'string' || typeof value === 'number') return value
  return String(value)
}
</script>

<template>
  <div class="finance-ledger-view" :aria-busy="loading || state === 'loading'" v-loading="loading">
    <slot name="filters" />

    <el-alert v-if="state === 'error'" :title="error || '财务台账暂时无法读取，请刷新后重试。'" type="error" :closable="false">
      <ActionButton v-if="retryable" @click="emit('retry')">重试</ActionButton>
    </el-alert>
    <div v-else-if="state === 'loading'" class="finance-ledger-loading" role="status">正在加载台账数据…</div>
    <template v-else>
      <div v-if="summaryCards.length" class="ledger-summary-cards" :style="{ '--summary-card-count': summaryCards.length }" :aria-label="summaryLabel">
        <div v-for="card in summaryCards" :key="card.key" class="ledger-stat">
          <span>{{ card.label }}</span>
          <strong>{{ card.value }}</strong>
          <small v-if="card.hint">{{ card.hint }}</small>
        </div>
      </div>

      <slot name="before-table" />

      <section class="ledger-records">
        <div class="ledger-table-heading">
          <h2>{{ title }} <span>· 共 {{ total }} 条</span></h2>
          <div class="ledger-table-heading-actions"><slot name="heading-actions" /></div>
        </div>
        <el-table :data="rows" stripe :row-key="rowKey" :empty-text="emptyText">
          <el-table-column
            v-for="column in columns"
            :key="column.key"
            :label="column.label"
            :width="column.width"
            :min-width="column.minWidth"
            :align="column.align || 'left'"
            :fixed="column.fixed"
            :show-overflow-tooltip="column.showOverflowTooltip"
          >
            <template #default="{ row }">
              <TableRowActions v-if="column.action" :actions="[{ key: column.key, label: column.actionLabel || '查看' }]" @select="emit('open', row)" />
              <slot v-else :name="`cell-${column.key}`" :row="row" :value="cellValue(row, column.key)">
                {{ textValue(cellValue(row, column.key)) }}
              </slot>
            </template>
          </el-table-column>
        </el-table>
        <div class="ledger-pagination">
          <el-pagination
            :current-page="page"
            :page-size="pageSize"
            :page-sizes="[10, 20, 50, 100]"
            :total="total"
            layout="total,sizes,prev,pager,next"
            @current-change="emit('page', $event)"
            @size-change="emit('update:pageSize', $event)"
          />
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./FinanceLedgerView.scss"></style>
