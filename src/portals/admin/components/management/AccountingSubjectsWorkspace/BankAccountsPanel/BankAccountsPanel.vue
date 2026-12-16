<script setup lang="ts">
import TableRowActions from '../../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../../shared/components/ActionButton/ActionButton.vue'
import StatusTag from '../../../../../../shared/components/StatusTag/StatusTag.vue'
import type { BankAccount } from '../../../../services/management/accounting'
import { maskBankAccount, bankAccountTypeName } from '../bankAccountPresentation'
defineProps<{ name: string; accounts: BankAccount[]; loading: boolean; ready: boolean; busy: boolean }>()
defineEmits<{ add: []; toggle: [account: BankAccount]; shares: [account: BankAccount] }>()
const accountTypeName = bankAccountTypeName
</script>
<template>
  <section class="table-card bank-accounts-panel">
    <div class="admin-toolbar"><h2>{{ name }}</h2><div class="admin-toolbar__actions"><el-button type="primary" @click="$emit('add')" :disabled="!ready">新增银行账户</el-button></div></div>
    <el-table v-loading="loading" class="jd-list-table" :data="accounts" empty-text="此主体暂无银行账户" row-key="account_reference_id">
      <el-table-column label="账户" min-width="140" prop="account_name_snapshot" />
      <el-table-column label="银行／账号" min-width="190"><template #default="{ row }"><div>{{ row.bank_name_snapshot }}</div><span>{{ maskBankAccount(row.masked_account_no_snapshot) }}</span></template></el-table-column>
      <el-table-column label="账户类型" min-width="140"><template #default="{ row }">{{ accountTypeName(row.account_attribute) }}<div v-if="row.account_holder">{{ row.account_holder }}</div></template></el-table-column>
      <el-table-column label="所属部门" min-width="140"><template #default="{ row }">{{ row.department_name || '归属待核实' }}</template></el-table-column>
      <el-table-column label="状态" width="90"><template #default="{ row }"><StatusTag :status="row.status === 'ACTIVE' ? '启用' : '停用'" :tone="row.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
      <el-table-column label="操作" width="220"><template #default="{ row }"><TableRowActions><ActionButton @click="$emit('shares', row)">部门可见范围</ActionButton><ActionButton @click="$emit('toggle', row)" :disabled="!ready || busy"  :type="row.status === 'ACTIVE' ? 'warning' : 'success'">{{ row.status === 'ACTIVE' ? '停用' : '启用' }}</ActionButton></TableRowActions></template></el-table-column>
    </el-table>
  </section>
</template>

<style scoped lang="scss" src="./BankAccountsPanel.scss"></style>
