<script setup lang="ts" generic="Person extends DepartmentPersonRow">
import { computed } from 'vue'
import ActionButton from '../../../components/ActionButton/ActionButton.vue'
import { departmentPeoplePageSize, type useDepartmentPeopleSearch } from '../../../composable/organization/useDepartmentPeopleSearch'
import { statusLabel, statusTagMeta } from '../../../labels/statusCatalog'
import { maskFinanceAccountNumber } from '../../../mappings/financePayee'
import { personUserTypeLabel } from '../../../mappings/personUserType'
import { ListSearchPanel } from '../../../search'
import type { DepartmentPersonHolderAccount, DepartmentPersonRow } from '../../../types/organization/DepartmentPeopleTypes'

const props = withDefaults(defineProps<{
  filters: Pick<ReturnType<typeof useDepartmentPeopleSearch>, 'fields' | 'search'>
  searchNamespace: string
  people?: { results: { items: Person[]; total: number }; activeCount: number; inactiveCount: number }
  loading: boolean
  departmentName?: string
  emptyCount?: number
  nameWidth?: number
  positionWidth?: number
  accounts: readonly DepartmentPersonHolderAccount[]
  accountsLoading: boolean
  accountsError: boolean
  accountScopeSelected?: boolean
}>(), { nameWidth: 110, positionWidth: 100, accountScopeSelected: true })

const emit = defineEmits<{
  'open-person': [person: Person]
  'retry-accounts': []
}>()

defineSlots<{
  name(props: { person: Person }): unknown
  columns(): unknown
}>()

const accountsByHolder = computed(() => {
  const byHolder = new Map<string, DepartmentPersonHolderAccount[]>()
  for (const account of props.accounts) {
    const holder = account.accountHolder?.trim()
    if (account.accountAttribute !== 'PRIVATE_RESERVE' || !holder) continue
    const accounts = byHolder.get(holder) ?? []
    accounts.push(account)
    byHolder.set(holder, accounts)
  }
  return byHolder
})
const total = computed(() => props.people?.results?.total)
</script>

<template>
  <div class="people-list">
    <div class="people-list__title">
      <h2>本部门人员</h2>
      <span v-if="departmentName">{{ departmentName }}</span>
    </div>
    <div class="people-list__stats">
      <span>在职 <b>{{ people?.activeCount ?? emptyCount ?? '—' }}</b></span>
      <span>离职/停用 <b>{{ people?.inactiveCount ?? emptyCount ?? '—' }}</b></span>
      <span>合计 <b>{{ total ?? emptyCount ?? '—' }}</b></span>
    </div>
    <ListSearchPanel
      :namespace="searchNamespace" :fields="filters.fields"
      :draft="filters.search.draft.value" :applied="filters.search.applied.value" :errors="filters.search.errors.value"
      @edit="filters.search.edit" @query="filters.search.apply" @reset="filters.search.reset" @clear="filters.search.clear"
    />
    <el-alert
      v-if="accountsError"
      title="本部门账户读取失败，人员列表已保留；请重试后查看持有人账户。"
      type="warning" :closable="false" show-icon
    >
      <template #default><ActionButton type="warning" @click="emit('retry-accounts')">重新读取账户</ActionButton></template>
    </el-alert>
    <el-table
      v-loading="loading" :data="people?.results?.items || []" stripe empty-text="暂无人员"
      @row-click="(row: Person) => emit('open-person', row)"
    >
      <el-table-column prop="displayName" label="姓名" :min-width="nameWidth">
        <template #default="{ row }"><slot name="name" :person="row">{{ row.displayName }}</slot></template>
      </el-table-column>
      <el-table-column prop="personCode" label="编号" min-width="130" />
      <el-table-column prop="positionName" label="职位" :min-width="positionWidth" />
      <el-table-column label="用户类型" min-width="100">
        <template #default="{ row }">{{ personUserTypeLabel(row.userType) }}</template>
      </el-table-column>
      <el-table-column prop="maskedPhone" label="联系方式" min-width="130" />
      <el-table-column label="银行账户（按持有人姓名）" min-width="240">
        <template #default="{ row }">
          <span v-if="accountsLoading">正在读取</span>
          <span v-else-if="!accountScopeSelected">账户资料不可用</span>
          <span v-else-if="accountsError">—</span>
          <ul v-else-if="accountsByHolder.has(row.displayName?.trim())" class="people-list__accounts">
            <li v-for="account in accountsByHolder.get(row.displayName?.trim())" :key="account.accountReferenceId">
              <span>{{ account.accountName }} · {{ account.bankName }} {{ maskFinanceAccountNumber(account.maskedAccountNumber) }}</span>
              <el-tag v-if="account.status === 'INACTIVE'" type="info" size="small">停用</el-tag>
            </li>
          </ul>
          <span v-else class="people-list__no-account">暂无同名持有人登记</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="95">
        <template #default="{ row }">
          <el-tag size="small" :type="statusTagMeta('organization.person', row.status).tone">
            {{ statusLabel('organization.person', row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <slot name="columns" />
    </el-table>
    <el-pagination
      v-if="total !== undefined && total > departmentPeoplePageSize" v-model:current-page="filters.search.page.value"
      :page-size="departmentPeoplePageSize" :total="total" layout="prev, pager, next, total"
    />
  </div>
</template>

<style scoped lang="scss" src="./DepartmentPeopleList.scss"></style>
