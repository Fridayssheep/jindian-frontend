<script setup lang="ts" generic="Row extends FinanceRecordViewModel">
import type { FinanceKind, FinanceRecordViewModel } from '../../../types/finance/FinanceModels'
import type { FinanceRegistrationColumnContext } from '../../../types/finance/FinanceRegistrationColumnContext'
import ActionButton from '../../ActionButton/ActionButton.vue'
import { financeCashPartyName, financeCashPartyNames } from '../../../mappings/financePartyPresentation'
defineProps<{
  kind: FinanceKind
  taskLabel: string
  context: (row: Row) => FinanceRegistrationColumnContext
  categoryLabel?: string
  counterpartyLabel?: string
  payerAccount?: (row: Row) => string
  payeeAccount?: (row: Row) => string
}>()
</script>
<template>
  <el-table-column :label="taskLabel" min-width="205"><template #default="{ row }"><slot name="task" :row="row" :context="context(row)">{{ context(row).taskName }}<div v-if="kind === 'INCOME'" class="table-subtext">{{ context(row).projectName }}</div></slot></template></el-table-column>
  <el-table-column v-if="kind === 'PAYMENT'" :label="categoryLabel || '财务科目类型'" min-width="155"><template #default="{ row }">{{ context(row).category }}</template></el-table-column>
  <template v-else>
    <el-table-column label="一级财务科目" min-width="155"><template #default="{ row }">{{ context(row).primarySubject }}</template></el-table-column>
    <el-table-column label="二级财务科目" min-width="175"><template #default="{ row }">{{ context(row).secondarySubject }}</template></el-table-column>
    <el-table-column label="收款业务类型" min-width="150"><template #default="{ row }">{{ context(row).incomeType }}</template></el-table-column>
  </template>
  <el-table-column :label="counterpartyLabel || '责任对方'" min-width="165"><template #default="{ row }"><el-popover v-if="context(row).counterparty === '多方往来'" trigger="click" :title="counterpartyLabel ? `${counterpartyLabel}明细` : '责任对象明细'" :width="320"><template #reference><ActionButton>多方往来</ActionButton></template><p>{{ context(row).responsibilityNames }}</p></el-popover><span v-else>{{ context(row).counterparty }}</span></template></el-table-column>
  <el-table-column v-if="payerAccount" label="付款账户" min-width="185"><template #default="{ row }">{{ payerAccount(row) }}</template></el-table-column>
  <el-table-column v-if="payeeAccount" label="收款账户" min-width="185"><template #default="{ row }">{{ payeeAccount(row) }}</template></el-table-column>
  <el-table-column v-if="kind === 'PAYMENT' ? !payeeAccount : !payerAccount" :label="kind === 'PAYMENT' ? '实际收款对象' : '实际付款方'" min-width="185"><template #default="{ row }"><el-popover v-if="(row.partyDisplay?.cashParties.length || 0) > 1" trigger="click" title="各笔收付对象" :width="360"><template #reference><ActionButton>{{ financeCashPartyName(row.partyDisplay) }}</ActionButton></template><p>{{ financeCashPartyNames(row.partyDisplay) }}</p></el-popover><span v-else>{{ financeCashPartyName(row.partyDisplay) }}</span></template></el-table-column>
  <el-table-column v-if="kind === 'INCOME' && !payerAccount" label="汇款账户户名" min-width="165"><template #default="{ row }">{{ context(row).remitterAccountName || '未提供' }}</template></el-table-column>
  <el-table-column label="是否委托" width="100"><template #default="{ row }">{{ context(row).entrusted }}</template></el-table-column>
  <el-table-column label="申请人" min-width="135"><template #default="{ row }">{{ context(row).applicant }}</template></el-table-column>
</template>
