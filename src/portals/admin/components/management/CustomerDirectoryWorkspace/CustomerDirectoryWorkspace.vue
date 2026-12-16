<script setup lang="ts">
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useMutation, useQueryClient } from 'vue-query'
import { customersApi as api, type DepartmentCustomer } from '../../../services/management/customers'
import type { CustomerContact } from '../../../services/management/configuration'

const maintenance = useAdminWorkspaceAccess()
const props = withDefaults(defineProps<{ kind?: 'CUSTOMER'|'OWNER'; title?: string }>(), { kind: 'CUSTOMER', title: '客户与联系人' })
const directoryApi = computed(() => props.kind === 'CUSTOMER' ? api : api.directory(props.kind))
const noun = computed(() => props.kind === 'CUSTOMER' ? '客户' : props.title)
const department = ref(''), keyword = ref(''), status = ref('ACTIVE')
const selected = ref<DepartmentCustomer | null>(null), editing = ref<DepartmentCustomer | null>(null)
const customerEditor = ref(false), customerName = ref(''), contactEditor = ref(false)
const editingContact = ref<CustomerContact | null>(null), error = ref(''), notice = ref('')
const contactForm = reactive({ name: '', position: '', phone: '', email: '' })
const client = useQueryClient()
const selectedInScope = computed(() => !!department.value && !!selected.value && (props.kind === 'OWNER' || selected.value.departmentId === department.value))
watch(department, (_next, previous) => { for (const key of ['department-customers', 'department-contacts']) { void client.cancelQueries(['admin-configuration', key, props.kind, previous]); client.removeQueries(['admin-configuration', key, props.kind, previous]) } selected.value = null; editing.value = null; editingContact.value = null; customerEditor.value = false; contactEditor.value = false; error.value = ''; notice.value = '' }, { flush: 'sync' })
const departments = useQuery(['admin-configuration', 'customer-departments'], api.departments) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.departments>> | undefined> }
const customers = useQuery(['admin-configuration', 'department-customers', props.kind, department, keyword, status], () => directoryApi.value.list(department.value, keyword.value, status.value), { enabled: computed(() => !!department.value) }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof directoryApi.value.list>> | undefined> }
const contacts = useQuery(['admin-configuration', 'department-contacts', props.kind, department, computed(() => selectedInScope.value ? selected.value?.id : null)], () => directoryApi.value.contacts(department.value, selected.value!.id), { enabled: selectedInScope }) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof directoryApi.value.contacts>> | undefined> }
const failure = computed(() => error.value || [departments.error.value, customers.error.value, contacts.error.value].find(e => e instanceof Error)?.message || '')
function failed(e: unknown) { error.value = e instanceof Error ? e.message : '操作未完成，请重试' }
function refresh(d: string) { client.invalidateQueries(['admin-configuration', 'department-customers', props.kind, d]); client.invalidateQueries(['admin-configuration', 'department-contacts', props.kind, d]) }
const save = useMutation((c: { department: string; name: string; customer: DepartmentCustomer | null }) => directoryApi.value.save(c.department, c.name, c.customer), { onSuccess: (value, c) => { refresh(c.department); if (department.value === c.department) { notice.value = `${props.title}已保存`; customerEditor.value = false; selected.value = value; error.value = '' } }, onError: failed })
const archive = useMutation((c: { department: string; customer: DepartmentCustomer }) => directoryApi.value.archive(c.department, c.customer), { onSuccess: (_, c) => { refresh(c.department); if (department.value === c.department) { selected.value = null; notice.value = `${props.title}已归档`; error.value = '' } }, onError: failed })
const saveContact = useMutation((c: { department: string; customerId: string; contact: CustomerContact | null; form: typeof contactForm }) => directoryApi.value.saveContact(c.department, c.customerId, c.contact, c.form), { onSuccess: (_, c) => { refresh(c.department); if (department.value === c.department && selected.value?.id === c.customerId) { contactEditor.value = false; notice.value = '联系人已保存'; error.value = '' } }, onError: failed })
const deleteContact = useMutation((c: { department: string; contact: CustomerContact }) => directoryApi.value.deleteContact(c.department, c.contact), { onSuccess: (_, c) => { refresh(c.department); if (department.value === c.department) notice.value = '联系人已删除' }, onError: failed })
function open(c: DepartmentCustomer | null) { editing.value = c; customerName.value = c?.name || ''; customerEditor.value = true; error.value = '' }
function openContact(c: CustomerContact | null) { editingContact.value = c; Object.assign(contactForm, { name: c?.name || '', position: c?.position || '', phone: c?.phone || '', email: c?.email || '' }); contactEditor.value = true }
function select(c: DepartmentCustomer) { selected.value = c; contactEditor.value = false; editingContact.value = null; error.value = '' }
function submitCustomer() { if (maintenance.ready.value && !save.isLoading.value) save.mutate({ department: department.value, name: customerName.value, customer: editing.value }) }
function submitContact() { if (maintenance.ready.value && selected.value && !saveContact.isLoading.value) saveContact.mutate({ department: department.value, customerId: selected.value.id, contact: editingContact.value, form: { ...contactForm } }) }
</script>
<template>
  <section class="customer-directory">
    <div class="admin-toolbar table-card">
      <div class="admin-toolbar__filters">
        <el-select v-model="department" :aria-label="`${noun}所属部门`" :disabled="!maintenance.ready.value" filterable placeholder="请选择部门">
          <el-option value="" label="请选择部门" />
          <el-option v-for="d in departments.data.value" :key="d.departmentId" :value="d.departmentId" :label="d.departmentCode ? `${d.departmentName}（${d.departmentCode}）` : d.departmentName" />
        </el-select>
        <el-input v-model="keyword" :aria-label="`搜索${noun}`" :placeholder="`搜索${noun}名称`" clearable :disabled="!maintenance.ready.value || !department" />
        <el-select v-model="status" :aria-label="`${noun}状态`" :disabled="!maintenance.ready.value || !department">
          <el-option value="ACTIVE" label="启用" /><el-option value="ARCHIVED" label="已归档" />
        </el-select>
      </div>
      <div class="admin-toolbar__actions"><el-button type="primary" @click="open(null)" :disabled="!maintenance.ready.value || !department">新增{{ noun }}</el-button></div>
    </div>
    <el-alert v-if="failure" :title="failure" type="error" :closable="false" />
    <p v-if="notice" role="status" class="notice">{{ notice }}</p>
    <div v-if="!department" class="table-card empty">请先选择部门，再查询或新增{{ noun }}。</div>
    <div v-else class="directory-columns admin-master-detail">
      <section class="table-card">
        <div class="directory-section-heading"><h2>{{ noun }}列表</h2><span>{{ customers.data.value?.length || 0 }} 个</span></div>
        <el-table v-loading="customers.isLoading.value" class="jd-list-table" :data="customers.data.value || []" :empty-text="`该部门暂无${status === 'ACTIVE' ? '启用' : '已归档'}${noun}`" row-key="id" @row-click="select" :row-class-name="({ row }: { row: DepartmentCustomer }) => selected?.id === row.id ? 'is-selected' : ''">
          <el-table-column :label="noun" min-width="160"><template #default="{ row }"><span class="directory-name">{{ row.name }}</span></template></el-table-column>
          <el-table-column label="状态" width="90"><template #default="{ row }"><StatusTag :status="row.status === 'ACTIVE' ? '启用' : '已归档'" :tone="row.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
          <el-table-column label="操作" min-width="240"><template #default="{ row }"><TableRowActions>
            <ActionButton @click.stop="select(row)" :disabled="!maintenance.ready.value"  >联系人</ActionButton>
            <ActionButton @click.stop="open(row)" :disabled="!maintenance.ready.value"  >编辑</ActionButton>
            <ActionButton v-if="row.status === 'ACTIVE'" @click.stop="archive.mutate({ department, customer: row })" :disabled="!maintenance.ready.value || archive.isLoading.value"  type="warning">归档</ActionButton>
          </TableRowActions></template></el-table-column>
        </el-table>
      </section>
      <section class="table-card directory-contacts">
        <div class="directory-section-heading"><h2>{{ selected?.name || `选择${noun}后管理联系人` }}</h2><el-button v-if="selected?.status === 'ACTIVE'" type="primary" @click="openContact(null)" :disabled="!maintenance.ready.value">新增联系人</el-button></div>
        <el-table v-if="selected" v-loading="contacts.isLoading.value" class="jd-list-table" :data="contacts.data.value || []" empty-text="暂无联系人" row-key="id">
          <el-table-column label="姓名" min-width="100" prop="name" />
          <el-table-column label="职务" min-width="100"><template #default="{ row }">{{ row.position || '—' }}</template></el-table-column>
          <el-table-column label="电话" min-width="140"><template #default="{ row }">{{ row.phone || '—' }}</template></el-table-column>
          <el-table-column label="操作" width="156"><template #default="{ row }"><TableRowActions><ActionButton @click="openContact(row)" :disabled="!maintenance.ready.value"  >编辑</ActionButton><ActionButton type="danger" @click="deleteContact.mutate({ department, contact: row })" :disabled="!maintenance.ready.value || deleteContact.isLoading.value" >删除</ActionButton></TableRowActions></template></el-table-column>
        </el-table>
        <div v-else class="empty">从左侧选择{{ noun }}，查看和维护联系人。</div>
      </section>
    </div>
    <el-dialog append-to-body v-model="customerEditor" :title="`${editing ? '编辑' : '新增'}${noun}`" width="min(480px, 94vw)" align-center class="admin-dialog">
      <form class="admin-inline-form" @submit.prevent="submitCustomer">
        <el-alert v-if="props.kind === 'OWNER' && editing" title="修改共享业主资料会影响其他使用部门。" type="warning" :closable="false" />
        <label class="admin-field">{{ noun }}名称<el-input v-model="customerName" required maxlength="300" :placeholder="`请输入${noun}名称`" :aria-label="`${noun}名称`" :disabled="!maintenance.ready.value || save.isLoading.value" /></label>
        <el-alert v-if="failure" :title="failure" type="error" :closable="false" />
        <footer class="admin-form-actions button-group"><el-button @click="customerEditor = false">取消</el-button><el-button type="primary" native-type="submit" :loading="save.isLoading.value" :disabled="!maintenance.ready.value">保存{{ noun }}</el-button></footer>
      </form>
    </el-dialog>
    <el-dialog append-to-body v-model="contactEditor" :title="editingContact ? '编辑联系人' : '新增联系人'" width="min(560px, 94vw)" align-center class="admin-dialog">
      <form v-if="selected" class="admin-inline-form" @submit.prevent="submitContact">
        <el-alert v-if="props.kind === 'OWNER'" title="联系人资料由使用该业主的部门共享。" type="warning" :closable="false" />
        <div class="admin-form-grid">
          <label class="admin-field">姓名<el-input v-model="contactForm.name" aria-label="联系人姓名" required placeholder="联系人姓名" :disabled="!maintenance.ready.value || saveContact.isLoading.value" /></label>
          <label class="admin-field">职务<el-input v-model="contactForm.position" aria-label="职务" placeholder="职务" :disabled="!maintenance.ready.value || saveContact.isLoading.value" /></label>
          <label class="admin-field">电话<el-input v-model="contactForm.phone" aria-label="电话" placeholder="电话" :disabled="!maintenance.ready.value || saveContact.isLoading.value" /></label>
          <label class="admin-field">邮箱<el-input v-model="contactForm.email" aria-label="邮箱" type="email" placeholder="邮箱" :disabled="!maintenance.ready.value || saveContact.isLoading.value" /></label>
        </div>
        <el-alert v-if="failure" :title="failure" type="error" :closable="false" />
        <footer class="admin-form-actions button-group"><el-button @click="contactEditor = false">取消</el-button><el-button type="primary" native-type="submit" :loading="saveContact.isLoading.value" :disabled="!maintenance.ready.value">保存联系人</el-button></footer>
      </form>
    </el-dialog>
  </section>
</template>
<style scoped lang="scss" src="./CustomerDirectoryWorkspace.scss"></style>
