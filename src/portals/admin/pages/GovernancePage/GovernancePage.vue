<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import { computed, ref } from 'vue'
import { adminMenus, roleCatalog } from '../../services/governanceCatalog'

defineProps<{ section: string }>()
const search = ref('')
const filteredMenus = computed(() => adminMenus.filter(menu => !search.value.trim() || [menu.label, menu.group].join(' ').includes(search.value.trim())))
</script>

<template>
  <div class="admin-resource governance-workspace">
    <template v-if="section === 'roles'">
      <div class="admin-toolbar">
        <strong>角色职责</strong>
        <div class="admin-toolbar__actions button-group"><router-link to="/access/accounts" custom v-slot="{ href, navigate }"><el-button tag="a" :href="href" type="primary" @click="navigate">配置账号权限</el-button></router-link></div>
      </div>
      <el-table class="jd-list-table" :data="roleCatalog">
        <el-table-column prop="name" label="角色名称" width="160" />
        <el-table-column prop="scope" label="数据范围" width="140" />
        <el-table-column prop="description" label="职责说明" min-width="300" />
      </el-table>
    </template>
    <template v-else>
      <div class="admin-toolbar"><div class="admin-toolbar__filters"><el-input v-model="search" aria-label="搜索菜单" clearable placeholder="搜索菜单或功能分组" /></div></div>
      <el-table class="jd-list-table" :data="filteredMenus" empty-text="没有符合条件的菜单">
        <el-table-column prop="label" label="菜单名称" min-width="180" />
        <el-table-column prop="group" label="功能分组" min-width="180" />
        <el-table-column label="操作" width="110" fixed="right"><template #default="{ row }"><router-link v-slot="{ href, navigate }" custom :to="row.path"><TableRowActions><ActionButton tag="a" :href="href" @click="navigate">进入页面</ActionButton></TableRowActions></router-link></template></el-table-column>
      </el-table>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./GovernancePage.scss"></style>
