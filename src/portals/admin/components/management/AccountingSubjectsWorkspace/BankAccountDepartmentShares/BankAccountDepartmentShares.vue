<script setup lang="ts">
import TableRowActions from '../../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../../shared/components/ActionButton/ActionButton.vue'
import StatusTag from '../../../../../../shared/components/StatusTag/StatusTag.vue'
import type { BankCardDepartment, BankCardDepartmentShare, BankCardView } from '../../../../services/finance/bankAccountDepartmentShares'
import { bankAccountTypeName, bankShareStatusLabel, maskBankAccount } from '../bankAccountPresentation'
import { computed } from 'vue'

const props = defineProps<{
  card: BankCardView | null
  shares: BankCardDepartmentShare[]
  candidates: BankCardDepartment[]
  allowedActions: string[]
  unavailableReason: string | null
  loading: boolean
  error: string
  notice: string
  busy: boolean
}>()
const reason = defineModel<string>('reason', { required: true })
const targetDepartmentId = defineModel<string>('targetDepartmentId', { required: true })
const emit = defineEmits<{ create: []; changeStatus: [share: BankCardDepartmentShare]; refresh: [] }>()

const allowed = computed(() => new Set(props.allowedActions))
const canCreate = computed(() => allowed.value.has('CREATE_SHARE') && props.candidates.length > 0)
const canChangeStatus = computed(() => allowed.value.has('CHANGE_SHARE_STATUS'))
const noCandidateMessage = computed(() => {
  if (!props.card || props.candidates.length) return ''
  return props.unavailableReason || '当前核算主体没有可共享的其他关联部门。'
})
const createBlockedMessage = computed(() => {
  if (noCandidateMessage.value) return noCandidateMessage.value
  if (!allowed.value.has('CREATE_SHARE')) return '当前账号没有新增部门可见范围的操作授权。'
  return ''
})

function maskAccount(value: string | null | undefined) {
  return maskBankAccount(value)
}
function accountTypeName(value: string | null | undefined) {
  return bankAccountTypeName(value)
}
function statusLabel(value: string) {
  return bankShareStatusLabel(value)
}
function timeLabel(value: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}
</script>
<template>
  <div class="bank-share-drawer">
    <p class="bank-share-scope">仅影响选卡可见范围，不授予审核或收付款确认权限。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <p v-if="notice" class="bank-share-notice" role="status">{{ notice }}</p>
    <p v-if="loading && !card" class="bank-share-loading" role="status">正在读取银行卡部门可见范围…</p>
    <template v-if="card">
      <section class="bank-share-card" aria-label="银行卡信息">
        <div><span>账户名称</span><strong>{{ card.accountName || '—' }}</strong></div>
        <div><span>开户银行</span><strong>{{ card.bankName || '—' }}</strong></div>
        <div><span>银行账号</span><strong>{{ maskAccount(card.maskedAccountNumber) }}</strong></div>
        <div><span>核算主体</span><strong>{{ card.subjectName || '—' }}</strong></div>
        <div><span>来源部门</span><strong>{{ card.sourceDepartmentName || '—' }}</strong></div>
        <div><span>账户类型</span><strong>{{ accountTypeName(card.accountAttribute) }}</strong></div>
        <div><span>状态</span><strong><StatusTag :status="card.status === 'ACTIVE' ? '启用' : '停用'" :tone="card.status === 'ACTIVE' ? 'success' : 'info'" /></strong></div>
      </section>

      <section class="bank-share-section">
        <h3>新增部门可见范围</h3>
        <p v-if="createBlockedMessage" class="bank-share-policy" role="status">{{ createBlockedMessage }}</p>
        <label class="admin-field">目标部门
          <el-select v-model="targetDepartmentId" aria-label="目标部门" :disabled="!canCreate || busy" filterable placeholder="请选择可共享的部门">
            <el-option v-for="department in candidates" :key="department.departmentId" :value="department.departmentId" :label="department.departmentName" />
          </el-select>
        </label>
        <label class="admin-field">操作原因
          <el-input v-model="reason" aria-label="操作原因" maxlength="300" type="textarea" :rows="3" placeholder="请填写1至300字的操作原因" :disabled="busy" />
        </label>
        <div class="admin-form-actions button-group">
          <el-button :disabled="busy || loading" @click="emit('refresh')">刷新可见范围</el-button>
          <el-button type="primary" :disabled="!canCreate || !targetDepartmentId || !reason.trim() || busy" :loading="busy" @click="emit('create')">新增部门可见范围</el-button>
        </div>
      </section>

      <section class="bank-share-section">
        <h3>已有部门可见范围</h3>
        <el-table v-loading="loading" class="jd-list-table" :data="shares" empty-text="暂无部门可见范围" row-key="shareId">
          <el-table-column label="目标部门" min-width="140" prop="targetDepartmentName" />
          <el-table-column label="状态" width="90"><template #default="{ row }"><StatusTag :status="statusLabel(row.status)" :tone="row.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
          <el-table-column label="原因" min-width="180"><template #default="{ row }"><span class="bank-share-break">{{ row.reason || '—' }}</span></template></el-table-column>
          <el-table-column label="最近操作" min-width="210"><template #default="{ row }"><span class="bank-share-break">{{ row.updatedByAccountId || '—' }}</span><span class="bank-share-time">{{ timeLabel(row.updatedAt) }}</span></template></el-table-column>
          <el-table-column label="操作" width="100"><template #default="{ row }"><TableRowActions><ActionButton v-if="canChangeStatus"  :type="row.status === 'ACTIVE' ? 'warning' : 'success'" :disabled="busy || !reason.trim()" @click="emit('changeStatus', row)">{{ row.status === 'ACTIVE' ? '停用' : '启用' }}</ActionButton><span v-else>无状态变更权限</span></TableRowActions></template></el-table-column>
        </el-table>
        <p v-if="!canChangeStatus" class="bank-share-policy" role="status">当前账号没有变更部门可见范围状态的授权。</p>
        <p v-if="canChangeStatus" class="bank-share-help">停用或启用前，请先在“操作原因”中填写原因。</p>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./BankAccountDepartmentShares.scss"></style>
