<script setup lang="ts">
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, ref, watch, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { Refresh, Search } from '@element-plus/icons-vue'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import { identityWorkspaceApi } from '../../../services/management/accountIdentities'
import { accountingApi } from '../../../services/management/accounting'
import { api } from '../../../services/management/configuration'
import { financeDictionaryApi } from '../../../services/management/financeDictionaries'
import { eventName } from '../../../services/governanceCatalog'
import { auditChanges, auditFields, auditSummary, formatAuditTime, type AuditRow } from './auditPresentation'

const maintenance = useAdminWorkspaceAccess()
const props = defineProps<{ domain: string }>()
const type = ref('BUSINESS_CATEGORY'), keyword = ref(''), action = ref('')
const page = ref(1), pageSize = ref(20), selected = ref<AuditRow>()
const types = useQuery(['admin-configuration', 'types'], api.types, { enabled: computed(() => maintenance.ready.value && props.domain === 'business') })
const actors = useQuery(['admin-configuration', 'audit-actors'], accountingApi.accounts, { enabled: maintenance.ready, retry: false }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof accountingApi.accounts>> | undefined> }
const accountingActions: Record<string, string> = {
  CREATED: '创建主体', UPDATED: '修改主体', LINKED: '关联部门', GRANTED: '授予品牌身份', REVOKED: '撤销品牌身份',
  BANK_ACCOUNT_CREATED: '建立银行账户', BANK_ACCOUNT_ACTIVATED: '启用银行账户', BANK_ACCOUNT_DEACTIVATED: '停用银行账户',
}
const query = useQuery({
  queryKey: computed(() => ['admin-configuration', 'domain-audit', props.domain, type.value]),
  queryFn: readAudit, enabled: maintenance.ready, retry: false,
}) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<AuditRow[] | undefined> }

async function readAudit(): Promise<AuditRow[]> {
  if (props.domain === 'identity') return (await identityWorkspaceApi.audit()).map(a => ({ id: a.audit_event_id, title: eventName(a.event_type), time: a.occurred_at, actor: a.actor_id, request: a.request_id, detail: { ...a } }))
  if (props.domain === 'accounting') return (await accountingApi.audit()).map(a => ({ id: a.audit_id, title: accountingActions[a.action] || '核算配置变更', time: a.occurred_at, actor: a.actor_account_id, request: a.request_id, detail: { ...a } }))
  if (props.domain === 'business') return (await api.audit(type.value)).map(a => ({ id: a.id, title: a.event === 'DICTIONARY_CREATED' ? '新增字典项' : '字典变更', time: a.occurredAt, actor: a.actorId, request: a.requestId, detail: { ...a } }))
  return (await financeDictionaryApi.audit()).map((a, i) => ({ id: String(i), title: '财务字典变更', time: a.occurredAt, actor: '', request: '', detail: { ...a } }))
}

function actorName(id: string) {
  if (!id) return '未记录'
  const identity = maintenance.identity.data.value
  if (id === identity?.accountId) return identity.displayName || '当前管理员'
  const account = actors.data.value?.find(a => a.accountId === id)
  return account?.displayName || account?.username || '账号名称暂不可用'
}
function summary(row: AuditRow) {
  const target = actors.data.value?.find(a => a.accountId === row.detail.entity_id)
  return auditSummary(row, target ? target.displayName || target.username : '')
}
const actions = computed(() => [...new Set((query.data.value || []).map(row => row.title))])
const filtered = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase()
  return (query.data.value || []).filter(row => (!action.value || row.title === action.value)
    && (!search || `${JSON.stringify(row)} ${summary(row)} ${actorName(row.actor)} ${formatAuditTime(row.time)}`.toLocaleLowerCase().includes(search)))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
})
const rows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([keyword, action, type, pageSize], () => { page.value = 1 })
watch(() => props.domain, () => { page.value = 1; action.value = ''; keyword.value = ''; selected.value = undefined })
watch(filtered, value => { if ((page.value - 1) * pageSize.value >= value.length) page.value = 1 })
</script>

<template>
  <section class="admin-resource audit-workspace">
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <el-select v-if="domain === 'business'" v-model="type" aria-label="业务字典类型" :disabled="!maintenance.ready.value">
          <el-option v-for="t in types.data.value || []" :key="t.code" :value="t.code" :label="t.name" />
        </el-select>
        <el-input v-model="keyword" aria-label="搜索审计记录" placeholder="搜索操作人、操作或变更内容" :prefix-icon="Search" clearable :disabled="!maintenance.ready.value" />
        <el-select v-model="action" aria-label="操作类型" placeholder="全部操作" filterable clearable :disabled="!maintenance.ready.value">
          <el-option v-for="item in actions" :key="item" :value="item" :label="item" />
        </el-select>
      </div>
      <div class="admin-toolbar__actions"><el-button :icon="Refresh" :loading="query.isFetching.value" :disabled="!maintenance.ready.value" @click="query.refetch.value()">刷新审计</el-button></div>
    </div>
    <ResourceState :loading="query.isLoading.value" :error="(query.error.value as Error)?.message || (types.error.value as Error)?.message || ''" :empty="!filtered.length" :empty-description="keyword || action ? '没有符合条件的审计记录' : '暂无审计记录'" @retry="query.refetch.value()">
      <el-table class="jd-list-table audit-list-table" :data="rows" row-key="id">
        <el-table-column label="时间" width="185"><template #default="{ row }">{{ formatAuditTime(row.time) }}</template></el-table-column>
        <el-table-column prop="title" label="操作" width="140" />
        <el-table-column label="变更内容" min-width="240"><template #default="{ row }">{{ summary(row) }}</template></el-table-column>
        <el-table-column label="操作人" min-width="140"><template #default="{ row }">{{ actorName(row.actor) }}</template></el-table-column>
        <el-table-column label="详情" width="100" fixed="right"><template #default="{ row }"><TableRowActions><ActionButton :disabled="!maintenance.ready.value" @click="selected = row">查看详情</ActionButton></TableRowActions></template></el-table-column>
      </el-table>
      <div class="audit-mobile-list">
        <article v-for="row in rows" :key="row.id">
          <div class="audit-mobile-heading"><strong>{{ row.title }}</strong><ActionButton :disabled="!maintenance.ready.value" @click="selected = row">查看详情</ActionButton></div>
          <p>{{ summary(row) }}</p><time>{{ formatAuditTime(row.time) }}</time><span>{{ actorName(row.actor) }}</span>
        </article>
      </div>
    </ResourceState>
    <div v-if="filtered.length" class="audit-pagination">
      <span>共 {{ filtered.length }} 条</span>
      <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="filtered.length" :page-sizes="[20, 50, 100]" :pager-count="5" layout="prev, pager, next" small />
      <el-select v-model="pageSize" aria-label="每页记录数"><el-option v-for="size in [20, 50, 100]" :key="size" :value="size" :label="`${size} 条/页`" /></el-select>
    </div>
    <el-drawer append-to-body :model-value="!!selected" title="审计详情" size="min(640px, 96vw)" @close="selected = undefined">
      <div v-if="selected" class="audit-detail">
        <h2>{{ selected.title }}</h2>
        <el-descriptions :column="1" border>
          <el-descriptions-item label="时间（北京时间）">{{ formatAuditTime(selected.time) }}</el-descriptions-item>
          <el-descriptions-item label="操作人">{{ actorName(selected.actor) }}</el-descriptions-item>
          <el-descriptions-item label="办理对象">{{ summary(selected) }}</el-descriptions-item>
          <el-descriptions-item v-for="field in auditFields(selected)" :key="field.label" :label="field.label">{{ field.value }}</el-descriptions-item>
        </el-descriptions>
        <template v-if="auditChanges(selected).length">
          <h3>变更前后</h3>
          <el-table :data="auditChanges(selected)" class="jd-list-table"><el-table-column prop="label" label="字段" width="100" /><el-table-column prop="before" label="变更前" min-width="160" /><el-table-column prop="after" label="变更后" min-width="160" /></el-table>
        </template>
        <el-collapse><el-collapse-item title="记录编号与原始数据" name="technical">
          <dl><dt>记录编号</dt><dd>{{ domain === 'finance' ? '未提供' : selected.id }}</dd><dt>账号编号</dt><dd>{{ selected.actor || '未记录' }}</dd><dt>请求关联号</dt><dd>{{ selected.request || '未记录' }}</dd></dl>
          <pre>{{ JSON.stringify(selected.detail, null, 2) }}</pre>
        </el-collapse-item></el-collapse>
      </div>
    </el-drawer>
  </section>
</template>

<style scoped lang="scss" src="./AuditWorkspace.scss"></style>
