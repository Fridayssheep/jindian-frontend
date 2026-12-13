<script setup lang="ts">
import { computed } from 'vue'
import { ListSearchPanel, type SearchField, type SearchValue } from '../../../../search'
import { bankAccountNumberInput } from '../../../../mappings/financeBankAccount'
import type { PersonalPayeeDirectoryModel } from '../../../../composable/finance/usePersonalPayeeDirectory'
import type { FinancePersonalPayee } from '../../../../types/finance/FinancePayee'
import { statusLabel, statusTagMeta } from '../../../../labels/statusCatalog'
import { maskFinanceAccountNumber } from '../../../../mappings/financePayee'
import TableRowActions from '../../../../components/TableRowActions/TableRowActions.vue'

const props = defineProps<{ model: PersonalPayeeDirectoryModel; peopleOnly?: boolean }>()
const {
  payeeFormRoot, payeeErrors, accountFormRoot, accountErrors,
  canMaintainPayees, canMaintainBankAccounts, readOnlyReason,
  keywordInput, keyword, payeeStatus, accountStatus, selectedPayeeId, selectedPayee, payees, accounts,
  payeesQuery, accountsQuery, queryError, actionError, actionNotice,
  payeeDialog, editingPayee, payeeDraft, accountDialog, editingAccount, accountDraft,
  savePayeeMutation, payeeStatusMutation, saveAccountMutation, accountStatusMutation,
  openPayee, openAccount, savePayee, saveAccount, applySearch, resetSearch,
} = props.model

const fields = [
  { key: 'keyword', label: '收款人姓名', type: 'text', placeholder: '输入收款人姓名' },
  { key: 'status', label: '个人收款档案状态', type: 'select', clearable: false, options: [
    { value: 'ACTIVE', label: '启用' }, { value: 'INACTIVE', label: '停用' }, { value: 'ALL', label: '全部' },
  ] },
] satisfies readonly SearchField[]
const draft = computed(() => ({ keyword: keywordInput.value, status: payeeStatus.value }))
const applied = computed(() => ({ keyword: keyword.value || undefined, status: payeeStatus.value === 'ACTIVE' ? undefined : payeeStatus.value }))
function editFilter(key: string, value: SearchValue | undefined) {
  const text = typeof value === 'string' ? value : ''
  if (key === 'keyword') keywordInput.value = text
  if (key === 'status') payeeStatus.value = text || 'ACTIVE'
}
function clearFilter(key: string) {
  editFilter(key, undefined)
  if (key === 'keyword') applySearch()
}

function selectPayee(payee: FinancePersonalPayee) {
  selectedPayeeId.value = payee.payeeId
}
</script>

<template>
  <div class="payee-directory" :class="{ 'payee-people-list': peopleOnly }">
    <el-alert v-if="!canMaintainPayees && !queryError" :title="readOnlyReason" type="info" :closable="false" show-icon />
    <el-alert v-if="queryError" :title="queryError" type="error" :closable="false" show-icon />
    <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
    <el-alert v-if="actionNotice" :title="actionNotice" type="success" :closable="false" show-icon />

    <ListSearchPanel namespace="personal-payees" label="个人收款档案筛选"
      :fields="fields" :draft="draft" :applied="applied" :errors="{}" :loading="payeesQuery.isFetching.value"
      @edit="editFilter" @query="applySearch" @reset="resetSearch" @clear="clearFilter">
      <template v-if="canMaintainPayees" #actions>
        <el-button type="primary" @click="openPayee()">新增收款人</el-button>
      </template>
    </ListSearchPanel>

    <div :class="{ 'directory-grid': !peopleOnly }">
      <section class="subpanel">
        <div class="subpanel-title"><h2>个人收款档案</h2><span>{{ payees.length }} 条</span></div>
        <el-table :data="payees" stripe highlight-current-row row-key="payeeId" :current-row-key="selectedPayeeId" v-loading="payeesQuery.isFetching.value" @row-click="selectPayee" empty-text="暂无个人收款档案">
          <el-table-column prop="displayName" label="收款人" min-width="150" />
          <el-table-column prop="personCode" label="人员编号" min-width="130" />
          <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="statusTagMeta('finance.accountDirectory', row.status || '').tone">{{ statusLabel('finance.accountDirectory', row.status || '') }}</el-tag></template></el-table-column>
          <el-table-column v-if="canMaintainPayees" label="操作" width="140" fixed="right"><template #default="{ row }">
            <TableRowActions :actions="[{ key: 'edit', label: '编辑' }, { key: 'status', label: row.status === 'ACTIVE' ? '停用' : '恢复', tone: row.status === 'ACTIVE' ? 'warning' : 'success', loading: payeeStatusMutation.isLoading.value }]" @select="action => action.key === 'edit' ? openPayee(row) : payeeStatusMutation.mutate({ payee: row, active: row.status !== 'ACTIVE' })" />
          </template></el-table-column>
        </el-table>
      </section>

      <section v-if="!peopleOnly" class="subpanel contacts-panel">
        <div class="subpanel-title">
          <div><h2>{{ selectedPayee?.displayName || '个人银行卡' }}</h2><span v-if="selectedPayee">{{ selectedPayee.personCode || selectedPayee.personId }}</span></div>
          <el-button v-if="canMaintainBankAccounts" type="primary" plain :disabled="selectedPayee?.status !== 'ACTIVE'" @click="openAccount()">新增银行卡</el-button>
        </div>
        <div class="directory-toolbar account-toolbar">
          <el-select v-model="accountStatus" aria-label="个人银行卡状态">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="停用" value="INACTIVE" />
            <el-option label="全部" value="ALL" />
          </el-select>
        </div>
        <el-table v-if="selectedPayee" :data="accounts" stripe v-loading="accountsQuery.isFetching.value" empty-text="该收款人暂无银行卡">
          <el-table-column prop="accountName" label="账户名称" min-width="130" />
          <el-table-column prop="bankName" label="开户银行" min-width="150" />
          <el-table-column label="银行账号" min-width="120"><template #default="{ row }">{{ maskFinanceAccountNumber(row.maskedAccountNumber) }}</template></el-table-column>
          <el-table-column label="账户类型" min-width="130"><template #default="{ row }">{{ statusLabel('finance.bankAccountType', row.accountAttribute || '') }}</template></el-table-column>
          <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="statusTagMeta('finance.accountDirectory', row.status || '').tone">{{ statusLabel('finance.accountDirectory', row.status || '') }}</el-tag></template></el-table-column>
          <el-table-column v-if="canMaintainBankAccounts" label="操作" width="140" fixed="right"><template #default="{ row }">
            <TableRowActions :actions="[{ key: 'edit', label: '编辑' }, { key: 'status', label: row.status === 'ACTIVE' ? '停用' : '恢复', tone: row.status === 'ACTIVE' ? 'warning' : 'success', disabled: row.status !== 'ACTIVE' && selectedPayee?.status !== 'ACTIVE', title: row.status !== 'ACTIVE' && selectedPayee?.status !== 'ACTIVE' ? '请先恢复个人收款档案' : undefined, loading: accountStatusMutation.isLoading.value }]" @select="action => action.key === 'edit' ? openAccount(row) : accountStatusMutation.mutate({ account: row, active: row.status !== 'ACTIVE' })" />
          </template></el-table-column>
        </el-table>
        <el-empty v-else description="选择左侧收款人后维护其银行卡" :image-size="64" />
      </section>
    </div>

    <el-dialog v-model="payeeDialog" :title="`${editingPayee ? '编辑' : '新增'}个人收款档案`" width="460px">
      <div ref="payeeFormRoot"><el-form label-position="top" :disabled="savePayeeMutation.isLoading.value" @submit.prevent="savePayee">
        <el-form-item label="收款人姓名" required :error="payeeErrors.name" data-validation-field="name"><el-input v-model="payeeDraft" maxlength="200" /></el-form-item>
        <button type="submit" hidden />
      </el-form></div>
      <template #footer><el-button @click="payeeDialog = false">取消</el-button><el-button type="primary" :loading="savePayeeMutation.isLoading.value" @click="savePayee">保存</el-button></template>
    </el-dialog>

    <el-dialog v-model="accountDialog" :title="`${editingAccount ? '编辑' : '新增'}个人银行卡`" width="520px">
      <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" show-icon />
      <div ref="accountFormRoot"><el-form label-position="top" :disabled="saveAccountMutation.isLoading.value" @submit.prevent="saveAccount">
        <el-form-item label="账户名称" required :error="accountErrors.accountName" data-validation-field="accountName"><el-input v-model="accountDraft.accountName" maxlength="300" /></el-form-item>
        <el-form-item label="开户银行" required :error="accountErrors.bankName" data-validation-field="bankName"><el-input v-model="accountDraft.bankName" maxlength="300" /></el-form-item>
        <el-form-item label="完整银行账号" :required="!editingAccount" :error="accountErrors.accountNumber" data-validation-field="accountNumber"><el-input v-model="accountDraft.accountNumber" :aria-label="editingAccount ? '替换银行账号' : '完整银行账号'" v-bind="bankAccountNumberInput" :placeholder="editingAccount ? '留空保留原账号；替换时填写完整账号' : '填写8—30位数字的完整账号'" /></el-form-item>
        <button type="submit" hidden />
      </el-form></div>
      <p class="sensitive-note">页面只显示账号后四位；编辑时留空会保留已存账号。</p>
      <template #footer><el-button @click="accountDialog = false">取消</el-button><el-button type="primary" :disabled="!selectedPayee" :loading="saveAccountMutation.isLoading.value" @click="saveAccount">保存</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '../../../../styles/directory-feedback' as feedback;

@include feedback.directory-feedback;

.payee-directory {
  display: grid;
  gap: 12px;
}
.payee-people-list > div > .subpanel {
  padding: 0;
  border: 0;
}

.directory-toolbar,
.subpanel-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.directory-grid {
  display: grid;
  grid-template-columns: minmax(300px, 0.8fr) minmax(480px, 1.2fr);
  gap: 16px;
}

.subpanel {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
}

.subpanel-title h2 {
  margin: 0;
  font-size: 16px;
}

.subpanel-title span {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.account-toolbar {
  margin: 12px 0;
  justify-content: flex-end;
}

@media (max-width: 900px) {
  .directory-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
