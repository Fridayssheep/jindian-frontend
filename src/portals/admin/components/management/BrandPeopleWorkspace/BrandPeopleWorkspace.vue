<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import StatusTag from '../../../../../shared/components/StatusTag/StatusTag.vue'
import type { Ref } from 'vue'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { identityWorkspaceApi as api } from '../../../services/management/accountIdentities'

const maintenance = useAdminWorkspaceAccess()
const client = useQueryClient(), brand = ref(''), name = ref(''), error = ref(''), notice = ref('')
const createOpen = ref(false), search = ref('')
const brands = useQuery(['admin-configuration', 'account-identities', 'brands'], api.brands) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.brands>> | undefined> }
const people = useQuery({queryKey:computed(() => ['admin-configuration','account-identities','people','brand',brand.value]),queryFn:() => api.people('brand',brand.value),enabled:computed(() => !!brand.value)}) as Omit<ReturnType<typeof useQuery>, 'data'> & { data: Ref<Awaited<ReturnType<typeof api.people>> | undefined> }
const filteredPeople = computed(() => (people.data.value || []).filter(p => !search.value.trim() || [p.displayName, p.personCode].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())))
const selectedBrand = computed(() => brands.data.value?.find(b => b.financeSubjectId === brand.value))
const failure = computed(() => error.value || (brands.error.value as Error)?.message || (people.error.value as Error)?.message || '')
const pending = ref<{ brand: string; name: string; key: string }>()
const create = useMutation(() => {
  const value = name.value.trim()
  if (!pending.value || pending.value.brand !== brand.value || pending.value.name !== value) pending.value = {brand:brand.value,name:value,key:createUuid()}
  return api.createPerson(brand.value,value,pending.value.key)
}, {onSuccess:async () => {name.value='';pending.value=undefined;createOpen.value=false;notice.value='品牌人员档案已建立';error.value='';await client.invalidateQueries(['admin-configuration','account-identities'])},onError:(e:Error) => {error.value=e.message;notice.value=''}})
function openCreate() { name.value = ''; error.value = ''; notice.value = ''; pending.value = undefined; createOpen.value = true }
function submitPerson() { if (maintenance.ready.value && !create.isLoading.value && brand.value) create.mutate() }
watch(brand, () => {name.value='';error.value='';notice.value='';pending.value=undefined;createOpen.value=false;search.value=''})
</script>
<template>
  <section class="admin-resource brand-people-workspace">
    <el-alert v-if="failure && !createOpen" :title="failure" type="error" :closable="false" show-icon />
    <p v-if="notice" role="status" class="success">{{ notice }}</p>
    <div class="admin-toolbar">
      <div class="admin-toolbar__filters">
        <label class="admin-field brand-people-selector">品牌公司
          <el-select v-model="brand" aria-label="品牌公司" :disabled="!maintenance.ready.value || create.isLoading.value" filterable placeholder="请选择品牌公司"><el-option v-for="b in brands.data.value || []" :key="b.financeSubjectId" :value="b.financeSubjectId" :label="b.name" /></el-select>
        </label>
        <el-input v-if="brand" v-model="search" clearable aria-label="搜索品牌人员" placeholder="搜索姓名或人员编号" />
      </div>
      <div class="admin-toolbar__actions button-group">
        <router-link v-if="brand" to="/access/accounts" custom v-slot="{ href, navigate }"><el-button tag="a" :href="href" @click="navigate">前往账号与身份</el-button></router-link>
        <el-button type="primary" :disabled="!maintenance.ready.value || !brand || create.isLoading.value" @click="openCreate">新建品牌人员</el-button>
      </div>
    </div>
    <el-table v-if="brand" v-loading="people.isLoading.value" class="jd-list-table" :data="filteredPeople" :empty-text="search ? '没有符合条件的人员' : '该品牌暂无人员'" row-key="personId">
      <el-table-column label="姓名" min-width="180"><template #default="{ row: p }"><strong class="brand-person-name">{{ p.displayName }}</strong></template></el-table-column>
      <el-table-column prop="personCode" label="人员编号" min-width="180" />
      <el-table-column label="状态" width="120"><template #default="{ row: p }"><StatusTag :status="p.status === 'ACTIVE' ? '有效' : '停用'" :tone="p.status === 'ACTIVE' ? 'success' : 'info'" /></template></el-table-column>
    </el-table>
    <el-empty v-else :image-size="96" description="选择品牌公司，查看所属人员" />
  </section>

  <el-dialog v-model="createOpen" title="新建品牌人员" width="min(480px, calc(100vw - 32px))" append-to-body destroy-on-close :close-on-click-modal="true">
    <el-alert v-if="failure && createOpen" :title="failure" type="error" :closable="false" show-icon />
    <form id="admin-create-brand-person" class="brand-person-form" @submit.prevent="submitPerson">
      <div class="brand-person-context"><span>品牌公司</span><strong>{{ selectedBrand?.name }}</strong></div>
      <label class="admin-field">人员姓名<el-input v-model="name" required maxlength="200" aria-label="新建品牌人员姓名" :disabled="!maintenance.ready.value || create.isLoading.value" /></label>
    </form>
    <template #footer><div class="admin-form-actions button-group"><el-button @click="createOpen = false">取消</el-button><el-button form="admin-create-brand-person" native-type="submit" type="primary" :loading="create.isLoading.value" :disabled="!maintenance.ready.value || !brand">建立品牌人员档案</el-button></div></template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./BrandPeopleWorkspace.scss"></style>
