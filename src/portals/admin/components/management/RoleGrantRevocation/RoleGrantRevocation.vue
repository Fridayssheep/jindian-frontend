<script setup lang="ts">
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { ref } from 'vue'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { StatusTagTone } from '../../../../../shared/labels/statusCatalog'
import { roleName, scopeName } from '../../../services/governanceCatalog'
import type { RoleGrant, RoleGrantAccount } from '../../../services/management/accountIdentities'

const props = withDefaults(defineProps<{
  personName: string
  accounts: RoleGrantAccount[]
  departmentName: (id: string | null) => string
  ready: boolean
  busy?: boolean
  loading?: boolean
  loadError?: string
}>(), { busy: false, loading: false, loadError: '' })
const emit = defineEmits<{ revoke: [payload: { account: RoleGrantAccount; grant: RoleGrant }] }>()

const pending = ref<{ account: RoleGrantAccount; grant: RoleGrant } | null>(null)

function departmentOf(grant: RoleGrant) { return grant.departmentId ? props.departmentName(grant.departmentId) : '全局' }
function grantStatus(grant: RoleGrant): { label: string; tone: StatusTagTone } {
  if (grant.status === 'ACTIVE') return { label: '有效', tone: 'success' }
  if (grant.status === 'INACTIVE' || grant.status === 'REVOKED') return { label: '已撤销', tone: 'info' }
  return { label: '状态待确认', tone: 'info' }
}
function open(account: RoleGrantAccount, grant: RoleGrant) { pending.value = { account, grant } }
function confirm() {
  const item = pending.value
  if (!item || !props.ready || props.busy) return
  pending.value = null
  emit('revoke', item)
}
function close(open: boolean) { if (!open) pending.value = null }
</script>

<template>
  <section class="admin-resource role-grant-revocation" aria-label="角色授权撤销">
    <header class="role-grant-revocation__heading">
      <div>
        <h2>角色授权</h2>
        <p>{{ personName }} · 共 {{ accounts.length }} 个账号 · 仅撤销选中的单条授权，不结束任职。</p>
      </div>
    </header>
    <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>
    <p v-else-if="loading" class="role-grant-revocation__loading" role="status">正在核对账号授权…</p>
    <el-empty v-else-if="!accounts.length" :image-size="60" description="该人员尚未开通登录账号" />
    <div v-else class="role-grant-accounts">
      <article v-for="account in accounts" :key="account.accountId" class="role-grant-account" :aria-label="`账号 ${account.username}`">
        <header>
          <div class="role-grant-account__identity">
            <strong>{{ account.username }}</strong>
            <span>{{ account.displayName }} · {{ account.status === 'ACTIVE' ? '启用' : '停用' }}</span>
          </div>
          <StatusTag :status="account.status === 'ACTIVE' ? '启用' : '停用'" :tone="account.status === 'ACTIVE' ? 'success' : 'info'" />
        </header>
        <p v-if="!account.grants.length" class="role-grant-account__empty">该账号暂无角色授权</p>
        <ul v-else>
          <li v-for="grant in account.grants" :key="grant.grantId">
            <div class="role-grant-item__identity">
              <strong>{{ roleName(grant.roleCode) }}</strong>
              <span>{{ grant.departmentId ? `${departmentOf(grant)} · ${scopeName(grant.dataScope)}` : scopeName(grant.dataScope) }}</span>
            </div>
            <StatusTag :status="grantStatus(grant).label" :tone="grantStatus(grant).tone" />
            <ActionButton v-if="grant.status === 'ACTIVE'"  type="danger" :disabled="!ready || busy" :aria-label="`撤销 ${account.username} 的${roleName(grant.roleCode)}授权`" @click="open(account, grant)">撤销授权</ActionButton>
            <span v-else class="role-grant-item__spacer" aria-hidden="true" />
          </li>
        </ul>
      </article>
    </div>

    <el-dialog :model-value="!!pending" title="撤销授权" width="min(480px, calc(100vw - 32px))" append-to-body destroy-on-close :close-on-click-modal="true" @update:model-value="close">
      <div v-if="pending" class="role-grant-confirmation">
        <p>仅撤销以下这一条角色授权，不结束任职，也不影响其他账号或角色。</p>
        <dl>
          <div><dt>账号</dt><dd>{{ pending.account.username }}（{{ pending.account.displayName }}）</dd></div>
          <div><dt>部门</dt><dd>{{ departmentOf(pending.grant) }}</dd></div>
          <div><dt>岗位</dt><dd>{{ roleName(pending.grant.roleCode) }}<span>（{{ scopeName(pending.grant.dataScope) }}）</span></dd></div>
        </dl>
      </div>
      <template #footer>
        <div class="admin-form-actions button-group">
          <el-button @click="pending = null">取消</el-button>
          <el-button type="danger" :loading="busy" :disabled="!ready || busy" @click="confirm">确认撤销</el-button>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped lang="scss" src="./RoleGrantRevocation.scss"></style>
