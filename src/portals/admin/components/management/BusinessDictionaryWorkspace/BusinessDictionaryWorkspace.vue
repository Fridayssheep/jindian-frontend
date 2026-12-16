<script setup lang="ts">
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { api, type Item, type DictionaryType, type Reference, type Audit } from '../../../services/management/configuration'

const maintenance = useAdminWorkspaceAccess()

const client = useQueryClient()
const error = ref(''), notice = ref('')
const section = ref('dictionary')
const type = ref('BUSINESS_CATEGORY')
const search = ref('')
const status = ref('ALL')
const panel = ref<'items' | 'audit'>('items')
const selected = ref<Item | null>(null)
const editing = ref(false)
const form = reactive({ code: '', name: '', sortOrder: 10, status: 'ACTIVE', reason: '' })
const types = useQuery<DictionaryType[], Error>({ queryKey: computed(() => ['admin-configuration', 'types']), queryFn: api.types, enabled: computed(() => section.value === 'dictionary') }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.types>> | undefined> }
const items = useQuery<Item[], Error>({ queryKey: computed(() => ['admin-configuration', 'items', type.value]), queryFn: () => api.items(type.value), enabled: computed(() => section.value === 'dictionary') }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.items>> | undefined> }
const audits = useQuery<Audit[], Error>({ queryKey: computed(() => ['admin-configuration', 'audit', type.value]), queryFn: () => api.audit(type.value), enabled: computed(() => section.value === 'dictionary' && panel.value === 'audit') }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.audit>> | undefined> }
const references = useQuery<Reference[], Error>({ queryKey: computed(() => ['admin-configuration', 'references', selected.value?.id]), queryFn: () => api.references(selected.value!.id), enabled: computed(() => !!selected.value) }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.references>> | undefined> }
const typeName = computed(() => types.data.value?.find(t => t.code === type.value)?.name || '业务字典')
const manageable = computed(() => types.data.value?.find(t => t.code === type.value)?.manageable === true)
const groups = computed(() => [...new Set(types.data.value?.map(t => t.group) || [])])
const filteredItems = computed(() => (items.data.value || []).filter(item => (status.value === 'HISTORICAL' ? item.recommendationStatus === 'HISTORICAL' : item.recommendationStatus !== 'HISTORICAL' && (status.value === 'ALL' || item.status === status.value)) && (item.name + item.code + item.source).toLowerCase().includes(search.value.toLowerCase())))
const protectedName = computed(() => !!selected.value && selected.value.referenceRows > 0)
const protectedStatus = computed(() => !!selected.value && (selected.value.baseline || selected.value.referenceRows > 0) && selected.value.status === 'ACTIVE')
const queryError = computed(() => types.error.value || items.error.value || audits.error.value)
watch(type, () => { selected.value = null; editing.value = false; search.value = ''; error.value = ''; notice.value = '' })
watch(section, () => { search.value = ''; selected.value = null; editing.value = false })
function open(item: Item | null) {
  selected.value = item; editing.value = true; error.value = ''; notice.value = ''
  Object.assign(form, { code: item?.code || '', name: item?.name || '', sortOrder: item?.sortOrder ?? 10, status: item?.status || 'ACTIVE', reason: '' })
}
function viewReferences(item: Item) { selected.value = item; editing.value = false }
const save = useMutation({
  mutationFn: () => selected.value
    ? api.update(selected.value.id, { expectedVersion: selected.value.version, name: form.name, sortOrder: form.sortOrder, status: form.status, reason: form.reason })
    : api.create({ type: type.value, code: form.code, name: form.name, sortOrder: form.sortOrder, reason: form.reason }),
  onSuccess: async () => {
    selected.value = null; editing.value = false; notice.value = '变更已保存，审计记录已生成'; error.value = ''
    await client.invalidateQueries(['admin-configuration', 'items']); await client.invalidateQueries(['admin-configuration', 'audit']); await client.invalidateQueries(['admin-configuration', 'references'])
  },
  onError: (e: Error) => { error.value = e.message },
})
function refresh() { error.value = ''; notice.value = ''; selected.value = null; editing.value = false; void client.invalidateQueries(['admin-configuration']) }
function auditText(detail: string) {
  try { const value = JSON.parse(detail) as { reason?: string; before?: Record<string, unknown> | null; after?: Record<string, unknown> | null; evidence?: unknown }
    const normalize = (row: Record<string, unknown> | null | undefined) => row ? { name: String(row.name ?? row.item_name ?? ''), status: String(row.status ?? ''), sortOrder: Number(row.sortOrder ?? row.sort_order ?? 0) } : null
    return { reason: value.reason || '未填写变更原因', before: normalize(value.before), after: normalize(value.after) } }
  catch { return { reason: detail, before: null, after: null } }
}
function auditTitle(event: string) {
  if (event === 'DICTIONARY_CREATED') return '新增字典项'
  if (event === 'DICTIONARY_UPDATED') return '修改字典项'
  const labels: Record<string,string> = { CREATED:'补齐推荐项', REUSED:'复用已确认项', SORTED:'纠正排序', DELETED:'删除旧项', HISTORICAL:'保留历史，停止新选用', BLOCKED_CONFLICT:'内容冲突，保留待核验' }
  return labels[event.replace('字典修正：','')] || event
}
function statusName(value: string) { return value === 'ACTIVE' ? '启用' : '停用' }
</script>
<template>
  <section class="admin-configuration">
    <div class="admin-toolbar table-card">
      <div class="admin-toolbar__filters">
        <el-select v-model="type" aria-label="业务字典类型" :disabled="!maintenance.ready.value" filterable>
          <el-option-group v-for="group in groups" :key="group" :label="group"><el-option v-for="entry in types.data.value?.filter(t => t.group === group)" :key="entry.code" :value="entry.code" :label="entry.name" /></el-option-group>
        </el-select>
        <el-input v-if="panel === 'items'" v-model="search" aria-label="搜索字典" placeholder="搜索名称或编码" clearable :disabled="!maintenance.ready.value" />
        <el-select v-if="panel === 'items'" v-model="status" aria-label="状态筛选" :disabled="!maintenance.ready.value"><el-option value="ALL" label="当前选项" /><el-option value="HISTORICAL" label="历史兼容项" /><el-option value="ACTIVE" label="启用" /><el-option value="INACTIVE" label="停用" /></el-select>
      </div>
      <div class="admin-toolbar__actions button-group">
        <el-button @click="refresh" aria-label="刷新配置数据" :disabled="!maintenance.ready.value">刷新</el-button>
        <el-button v-if="manageable" type="primary" @click="open(null)" :disabled="!maintenance.ready.value || !!queryError || items.isLoading.value">＋ 新增字典项</el-button>
      </div>
    </div>
    <el-alert v-if="error || queryError" :title="error || (queryError as Error)?.message" type="error" :closable="false" />
    <p v-if="notice" class="success" role="status">{{ notice }}</p>
    <section class="table-card dictionary-content">
      <div class="dictionary-heading"><h2>{{ typeName }}</h2><StatusTag v-if="!manageable" status="只读" tone="info" /></div>
      <el-tabs v-model="panel" class="dictionary-tabs">
        <el-tab-pane label="字典项" name="items" /><el-tab-pane label="变更记录" name="audit" />
      </el-tabs>
      <template v-if="panel === 'items'">
        <el-table v-loading="items.isLoading.value" class="jd-list-table" :data="filteredItems" empty-text="暂无匹配的字典项" row-key="id">
          <el-table-column type="expand" width="42"><template #default="{ row }"><dl class="dictionary-facts"><dt>编码</dt><dd>{{ row.code }}</dd><dt>来源</dt><dd>{{ row.source }}</dd><dt>版本</dt><dd>{{ row.version }}</dd></dl></template></el-table-column>
          <el-table-column label="名称" min-width="180" prop="name" />
          <el-table-column label="状态" width="110"><template #default="{ row }"><StatusTag :status="row.recommendationStatus === 'HISTORICAL' ? '历史兼容' : statusName(row.status)" :tone="row.status === 'ACTIVE' && row.recommendationStatus !== 'HISTORICAL' ? 'success' : 'info'" /></template></el-table-column>
          <el-table-column label="排序" width="85" prop="sortOrder" />
          <el-table-column label="引用" width="100"><template #default="{ row }"><el-button @click="viewReferences(row)" :disabled="!maintenance.ready.value" link type="primary">{{ row.referenceRows }} 条</el-button></template></el-table-column>
          <el-table-column label="操作" width="100"><template #default="{ row }"><TableRowActions><ActionButton v-if="manageable" @click="open(row)" :disabled="!maintenance.ready.value"  >编辑</ActionButton><span v-else class="muted">只读</span></TableRowActions></template></el-table-column>
        </el-table>
      </template>
      <template v-else>
        <div v-if="audits.isLoading.value" class="empty">正在读取变更记录…</div><div v-else-if="!audits.data.value?.length" class="empty">尚无变更记录</div>
        <div v-else class="audit-list"><article v-for="record in audits.data.value" :key="record.id">
          <div class="audit-head"><strong>{{ auditTitle(record.event) }}</strong><time>{{ new Date(record.occurredAt).toLocaleString('zh-CN', { hour12: false }) }}</time></div>
          <p>{{ auditText(record.detail).reason }}</p>
          <div class="audit-values" v-if="!auditText(record.detail).after && auditText(record.detail).before">{{ auditText(record.detail).before?.name }} → 已删除</div>
          <div class="audit-values" v-if="auditText(record.detail).after"><span v-if="auditText(record.detail).before">{{ auditText(record.detail).before?.name }} · {{ statusName(auditText(record.detail).before!.status) }} · 排序 {{ auditText(record.detail).before?.sortOrder }} → </span>{{ auditText(record.detail).after?.name }} · {{ statusName(auditText(record.detail).after!.status) }} · 排序 {{ auditText(record.detail).after?.sortOrder }}</div>
          <details><summary>记录详情</summary><dl class="dictionary-facts"><dt>操作账号</dt><dd>{{ record.actorId }}</dd><dt>关联编号</dt><dd>{{ record.requestId }}</dd></dl></details>
        </article></div>
      </template>
    </section>
    <el-drawer append-to-body :model-value="editing || !!selected" :title="editing ? (selected ? '编辑字典项' : '新增字典项') : '引用明细'" size="min(480px, 100vw)" class="admin-dialog" @close="editing = false; selected = null">
      <form v-if="editing" class="admin-inline-form" @submit.prevent="if (maintenance.ready.value && !save.isLoading.value) { error = ''; save.mutate() }">
        <label class="admin-field">编码<el-input aria-label="编码" v-model="form.code" maxlength="100" pattern="[A-Za-z0-9][A-Za-z0-9_.:\-]*" required placeholder="如 CUSTOM_OPTION" :disabled="!maintenance.ready.value || !!selected || save.isLoading.value" /></label>
        <label class="admin-field">名称<el-input aria-label="名称" v-model="form.name" maxlength="200" required placeholder="请输入中文名称" :disabled="!maintenance.ready.value || protectedName || save.isLoading.value" /><span v-if="protectedName" class="field-hint">已有 {{ selected?.referenceRows }} 条引用，不能修改名称。</span></label>
        <div class="admin-form-grid"><label class="admin-field">排序<el-input aria-label="排序" v-model.number="form.sortOrder" type="number" min="0" max="1000000" step="1" required :disabled="!maintenance.ready.value || save.isLoading.value" /></label><label class="admin-field">状态<el-select aria-label="状态" v-model="form.status" :disabled="!maintenance.ready.value || !selected || protectedStatus || save.isLoading.value"><el-option value="ACTIVE" label="启用" /><el-option value="INACTIVE" label="停用" /></el-select></label></div>
        <el-alert v-if="protectedStatus" :title="selected?.baseline ? '基础选项不能停用。' : '该选项已有引用，不能停用。'" type="warning" :closable="false" />
        <label class="admin-field">变更原因<el-input aria-label="变更原因" v-model="form.reason" :rows="3" maxlength="128" required placeholder="说明此次新增或调整的用途" :disabled="!maintenance.ready.value || save.isLoading.value" type="textarea" /></label>
        <el-alert v-if="error" :title="error" type="error" :closable="false" />
        <footer class="admin-form-actions button-group"><el-button @click="editing = false; selected = null">取消</el-button><el-button :disabled="!maintenance.ready.value" :loading="save.isLoading.value" native-type="submit" type="primary">保存变更</el-button></footer>
      </form>
      <template v-else><h3>{{ selected?.name }}</h3><p v-if="references.error.value" class="error">{{ (references.error.value as Error).message }}</p><div v-else-if="references.isLoading.value" class="empty">正在核对引用…</div><div v-else-if="!references.data.value?.length" class="empty">暂无引用明细</div><article v-for="entry in references.data.value" :key="entry.table" class="reference-entry"><div><strong>{{ entry.stage }}</strong><b>{{ entry.rows }} 条</b></div><details><summary>来源详情</summary><code>{{ entry.table }}<br>{{ entry.field }}</code></details></article></template>
    </el-drawer>
  </section>
</template>
<style lang="scss" src="./BusinessDictionaryWorkspace.scss"></style>
