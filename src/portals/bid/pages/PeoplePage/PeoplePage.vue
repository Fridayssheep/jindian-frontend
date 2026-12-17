<script setup lang="ts">
import { useDepartmentPeopleSearch } from '../../../../shared/composable/organization/useDepartmentPeopleSearch'
import DepartmentPeopleList from '../../../../shared/pages/organization/DepartmentPeopleList/DepartmentPeopleList.vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from 'vue-query'
import { internalIdentity } from '../../services/identityaccess/sessionScope'
import { useBidBusinessContext } from '../../composable/identityaccess/useBidBusinessContext'
import { getOrganizationPerson, getPeopleDirectoryContext, listOrganizationDepartments, listVisibleOrganizationPersons, reviseOrganizationPerson, type OrganizationAppointment, type OrganizationDepartment, type OrganizationDepartmentScope, type OrganizationPerson, type OrganizationPersonDetail, type OrganizationPersonPage, type PeopleDirectoryContext } from '../../services/organizationApi'
import { statusLabel as enumStatusLabel } from '../../../../shared/labels/statusCatalog'
import DepartmentDirectory from '../../components/DepartmentDirectory/DepartmentDirectory.vue'
import { listDepartmentBankAccounts, type InternalDepartmentBankAccount } from '../../services/finance/directory'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { maskFinanceAccountNumber } from '../../../../shared/mappings/financePayee'
import { personUserTypeLabel } from '../../../../shared/mappings/personUserType'

const route = useRoute(), router = useRouter()
const { selectedContext, requiresSelection, contextsQuery } = useBidBusinessContext()
const personId = computed(() => String(route.params.id || ''))
const peopleContextQuery = useQuery<PeopleDirectoryContext, Error>({
  queryKey: computed(() => ['r4', 'people-context', internalAuthorizationKey()]),
  queryFn: getPeopleDirectoryContext,
  enabled: computed(() => Boolean(internalIdentity.value && !personId.value)),
  retry: false,
})
const departmentScopes = computed<OrganizationDepartmentScope[]>(() => (peopleContextQuery.data.value?.departmentScopes || []) as OrganizationDepartmentScope[])
const selectedScope = computed(() => {
  const currentId = selectedContext.value?.departmentId
  return currentId ? departmentScopes.value.find(scope => scope.departmentId === currentId) ?? null : null
})
const departmentId = computed(() => {
  if (departmentScopes.value.length === 1) return departmentScopes.value[0]!.departmentId
  if (departmentScopes.value.length > 1) return selectedScope.value?.departmentId || ''
  return ''
})
const departmentScopeError = computed(() => {
  if (!internalIdentity.value || personId.value) return ''
  if (peopleContextQuery.error.value || peopleContextQuery.isLoading.value) return ''
  if (departmentScopes.value.length === 0) return '当前账号没有可查询的本部门人员范围。'
  if (departmentScopes.value.length > 1) {
    if (contextsQuery.error.value) return contextsQuery.error.value.message
    if (!departmentId.value && (requiresSelection.value || !contextsQuery.isLoading.value)) {
      return '请选择要查询的投标部门。'
    }
  }
  return ''
})
const filters = useDepartmentPeopleSearch()
const { search: { page }, name, position, status } = filters
const departmentsQuery = useQuery<OrganizationDepartment[], Error>({ queryKey: ['r4', 'departments'], queryFn: () => listOrganizationDepartments('') })
const departments = computed<OrganizationDepartment[]>(() => (departmentsQuery.data.value || []) as OrganizationDepartment[])
const peopleQuery = useQuery<OrganizationPersonPage, Error>({ queryKey: ['r4', 'people', departmentId, name, position, status, page], queryFn: () => listVisibleOrganizationPersons({ departmentId: departmentId.value, name: name.value, position: position.value, status: status.value, page: page.value }), enabled: computed(() => Boolean(departmentId.value)) })
const bankQuery = useQuery<InternalDepartmentBankAccount[], Error>({
  queryKey: computed(() => ['bid', 'people', 'department-bank-accounts', departmentId.value, internalAuthorizationKey()]),
  queryFn: () => listDepartmentBankAccounts(departmentId.value, 'ALL'),
  enabled: computed(() => Boolean(departmentId.value && !personId.value)),
  retry: false,
})
const bankAccountsUnavailable = computed(() => Boolean(bankQuery.error.value && !bankQuery.data.value))
const departmentAccounts = computed<InternalDepartmentBankAccount[]>(() => (bankQuery.data.value ?? [])
  .filter((account: InternalDepartmentBankAccount) => account.departmentId === departmentId.value))
const publicAccounts = computed(() => departmentAccounts.value
  .filter(account => account.accountAttribute === 'BASIC' || account.accountAttribute === 'GENERAL'))
const detailQuery = useQuery<OrganizationPersonDetail, Error>({ queryKey: ['r4', 'person-detail', personId], queryFn: () => getOrganizationPerson(personId.value), enabled: computed(() => Boolean(personId.value)) })
const queryError = computed(() => {
  if (peopleQuery.error.value?.message === 'Not Found') return '人员查询接口尚未部署：GET /api/internal/organization/persons。请更新当前连接的后端服务。'
  return peopleContextQuery.error.value?.message || departmentsQuery.error.value?.message || peopleQuery.error.value?.message || detailQuery.error.value?.message || ''
})
const selected = computed(() => detailQuery.data.value?.person)
function departmentLabel(id: string | null | undefined) {
  const department = departments.value.find(item => item.departmentId === id)
  return department ? `${department.departmentName}（${department.departmentCode}）` : '部门信息待加载'
}
function appointmentDepartmentLabel(appointment: OrganizationAppointment) {
  if (!appointment.departmentName) return '部门信息不可用'
  return appointment.departmentCode
    ? `${appointment.departmentName}（${appointment.departmentCode}）`
    : appointment.departmentName
}
const profileOpen = ref(false), saving = ref(false), feedback = ref('')
const nameDraft = ref(''), phoneDraft = ref('')
const canEdit = computed(() => detailQuery.data.value?.allowedActions?.includes('REVISE_PROFILE') === true)
function openPerson(id: string) { router.push(`/people/${encodeURIComponent(id)}`) }
function editProfile() { nameDraft.value = selected.value?.displayName || ''; phoneDraft.value = detailQuery.data.value?.contactPhone || ''; profileOpen.value = true; feedback.value = '' }
async function saveProfile() {
  if (!selected.value || !nameDraft.value.trim()) return
  saving.value = true; feedback.value = ''
  try { await reviseOrganizationPerson(selected.value.personId, selected.value.version, nameDraft.value.trim(), phoneDraft.value.trim() || null); profileOpen.value = false; feedback.value = '人员资料已更新'; await detailQuery.refetch(); await peopleQuery.refetch() }
  catch (error) { feedback.value = error instanceof Error ? error.message : '保存失败' }
  finally { saving.value = false }
}
const date = (value: string) => new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short' }).format(new Date(value))
</script>
<template>
  <component :is="personId ? 'div' : DepartmentDirectory" v-bind="personId ? {} : { mode: 'people' }">
  <div class="people-page">
    <el-alert v-if="feedback" :title="feedback" :type="feedback.includes('失败') || feedback.includes('变化') ? 'error' : 'success'" :closable="false" show-icon />
    <el-alert v-if="queryError" :title="queryError" type="error" :closable="false" show-icon />
    <el-alert v-if="departmentScopeError" :title="departmentScopeError" type="warning" :closable="false" show-icon />
    <div class="people-layout">
      <section class="panel person-panel" :class="{ 'department-people-list': !personId }">
        <template v-if="personId"><div class="panel-title"><h2>人员详情</h2></div>
          <template v-if="selected"><el-descriptions :column="2" border><el-descriptions-item label="姓名">{{ selected.displayName }}</el-descriptions-item><el-descriptions-item label="编号">{{ selected.personCode }}</el-descriptions-item><el-descriptions-item label="状态">{{ enumStatusLabel('organization.person', selected.status) }}</el-descriptions-item><el-descriptions-item label="部门">{{ departmentLabel(selected.departmentId) }}</el-descriptions-item><el-descriptions-item label="职位">{{ selected.positionName || '未填写' }}</el-descriptions-item><el-descriptions-item label="用户类型">{{ personUserTypeLabel(selected.userType) }}</el-descriptions-item><el-descriptions-item label="账号">{{ selected.username || '未开通' }}</el-descriptions-item><el-descriptions-item label="联系方式">{{ detailQuery.data.value?.contactPhone || selected.maskedPhone || '未填写' }}</el-descriptions-item></el-descriptions>
            <div v-if="canEdit" class="detail-actions"><el-button @click="editProfile">编辑资料</el-button></div>
            <h3>任职历史</h3><el-table :data="detailQuery.data.value?.appointments || []" stripe><el-table-column label="部门" min-width="190"><template #default="{ row }">{{ appointmentDepartmentLabel(row) }}</template></el-table-column><el-table-column prop="positionName" label="职位" /><el-table-column label="开始" width="125"><template #default="{ row }">{{ date(row.startedAt) }}</template></el-table-column><el-table-column label="结束" width="125"><template #default="{ row }">{{ row.endedAt ? date(row.endedAt) : '当前' }}</template></el-table-column></el-table>
          </template>
        </template>
        <template v-else>
          <!-- @vue-generic {OrganizationPerson} -->
          <DepartmentPeopleList
            :filters="filters" search-namespace="bid-people"
            :people="peopleQuery.data.value" :loading="peopleQuery.isFetching.value"
            :empty-count="0" :name-width="140" :position-width="110"
            :accounts="departmentAccounts" :accounts-loading="bankQuery.isLoading.value"
            :account-scope-selected="Boolean(departmentId)" :accounts-error="bankAccountsUnavailable"
            @retry-accounts="bankQuery.refetch()"
          >
            <template #name="{ person: row }">
              <el-button link type="primary" @click="openPerson(row.personId)">{{ row.displayName }}</el-button>
            </template>
          </DepartmentPeopleList>
          <template v-if="publicAccounts.length && !bankAccountsUnavailable">
            <h3>本部门对公账户</h3>
            <el-table :data="publicAccounts" stripe>
              <el-table-column prop="accountName" label="账户名称" min-width="160" />
              <el-table-column prop="bankName" label="开户银行" min-width="150" />
              <el-table-column label="银行账号" min-width="130"><template #default="{ row }">{{ maskFinanceAccountNumber(row.maskedAccountNumber) }}</template></el-table-column>
              <el-table-column label="账户类型" min-width="110"><template #default="{ row }">{{ enumStatusLabel('finance.bankAccountType', row.accountAttribute) }}</template></el-table-column>
              <el-table-column label="状态" width="95"><template #default="{ row }">{{ enumStatusLabel('finance.accountDirectory', row.status) }}</template></el-table-column>
            </el-table>
          </template>
        </template>
      </section>
    </div>
    <el-dialog v-model="profileOpen" title="编辑人员资料" width="440px"><div class="edit-fields"><el-input v-model="nameDraft" placeholder="姓名" /><el-input v-model="phoneDraft" placeholder="联系方式" /></div><template #footer><el-button @click="profileOpen = false">取消</el-button><el-button type="primary" :disabled="!nameDraft.trim()" :loading="saving" @click="saveProfile">保存</el-button></template></el-dialog>
  </div>
  </component>
</template>
<style scoped lang="scss" src="./PeoplePage.scss"></style>
