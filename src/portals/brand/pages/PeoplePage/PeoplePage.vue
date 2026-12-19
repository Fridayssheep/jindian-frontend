<script setup lang="ts">
import { useDepartmentPeopleSearch } from '../../../../shared/composable/organization/useDepartmentPeopleSearch'
import DepartmentPeopleList from '../../../../shared/pages/organization/DepartmentPeopleList/DepartmentPeopleList.vue'
import { computed, ref, watch } from 'vue'
import { useQuery } from 'vue-query'
import DepartmentDirectory from '../../components/DepartmentDirectory/DepartmentDirectory.vue'
import DetailDrawer from '../../../../shared/components/DetailDrawer/DetailDrawer.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { useBrandBusinessContext } from '../../composable/identityaccess/useBrandBusinessContext'
import { listBrandDepartmentPeople, type BrandDepartmentPeoplePage, type BrandDepartmentPerson } from '../../services/departmentPeople'
import { listManagedBrandBankAccounts } from '../../services/financeApi'
import { personUserTypeLabel } from '../../../../shared/mappings/personUserType'
import { statusLabel } from '../../../../shared/labels/statusCatalog'

const { selectedContext } = useBrandBusinessContext()
const departmentId = computed(() => selectedContext.value?.departmentId || '')
const scopeKey = computed(() => JSON.stringify(selectedContext.value))
const filters = useDepartmentPeopleSearch()
const { search, name, position, status } = filters
const { page } = search
const selected = ref<BrandDepartmentPerson | null>(null)
const peopleQuery = useQuery<BrandDepartmentPeoplePage, Error>({
  queryKey: ['brand', 'department-people', scopeKey, name, position, status, page],
  queryFn: () => listBrandDepartmentPeople({ name: name.value, position: position.value, status: status.value, page: page.value }),
  enabled: computed(() => Boolean(departmentId.value)), retry: false,
})
const accountsQuery = useQuery({
  queryKey: ['brand', 'department-people-accounts', scopeKey],
  queryFn: () => listManagedBrandBankAccounts('ALL'),
  enabled: computed(() => Boolean(departmentId.value)), retry: false,
})
const queryError = computed(() => peopleQuery.error.value?.message === 'Not Found'
  ? '当前后端尚未提供品牌本部门人员查询，请更新后端服务。' : peopleQuery.error.value?.message || '')
watch(departmentId, () => { selected.value = null; search.reset() })
</script>

<template>
  <DepartmentDirectory mode="people">
    <div class="department-people">
      <el-alert v-if="queryError" :title="queryError" type="error" :closable="false" show-icon>
        <template #default><ActionButton @click="peopleQuery.refetch.value()">重新读取人员</ActionButton></template>
      </el-alert>
      <!-- @vue-generic {BrandDepartmentPerson} -->
      <DepartmentPeopleList
        :filters="filters" search-namespace="brand-people"
        :people="peopleQuery.data.value" :loading="peopleQuery.isFetching.value"
        :department-name="selectedContext?.departmentName"
        :accounts="accountsQuery.data.value || []" :accounts-loading="accountsQuery.isLoading.value"
        :accounts-error="Boolean(accountsQuery.error.value)"
        @open-person="selected = $event" @retry-accounts="accountsQuery.refetch.value()"
      >
        <template #columns>
          <el-table-column label="操作" width="85">
            <template #default="{ row }"><ActionButton @click="selected = row">查看</ActionButton></template>
          </el-table-column>
        </template>
      </DepartmentPeopleList>
      <DetailDrawer :model-value="Boolean(selected)" title="人员详情" size="min(680px, 100vw)" @update:model-value="value => { if (!value) selected = null }">
        <el-descriptions v-if="selected" :column="2" border>
          <el-descriptions-item label="姓名">{{ selected.displayName }}</el-descriptions-item><el-descriptions-item label="编号">{{ selected.personCode }}</el-descriptions-item>
          <el-descriptions-item label="部门">{{ selectedContext?.departmentName }}</el-descriptions-item><el-descriptions-item label="职位">{{ selected.positionName || '未填写' }}</el-descriptions-item>
          <el-descriptions-item label="用户类型">{{ personUserTypeLabel(selected.userType) }}</el-descriptions-item><el-descriptions-item label="状态">{{ statusLabel('organization.person', selected.status) }}</el-descriptions-item>
          <el-descriptions-item label="联系方式">{{ selected.maskedPhone || '未填写' }}</el-descriptions-item><el-descriptions-item label="账号">{{ selected.username || '未开通' }}</el-descriptions-item>
        </el-descriptions>
      </DetailDrawer>
    </div>
  </DepartmentDirectory>
</template>

<style scoped lang="scss" src="./PeoplePage.scss"></style>
