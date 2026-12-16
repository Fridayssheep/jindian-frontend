<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
const route = useRoute()
const keyword = ref('')
const titles: Record<string, string> = { people:'人员库', accounts:'账号与访问', 'role-grants':'岗位授权', 'organization-portals':'组织与门户', parties:'外部主体与联系人', 'project-changes':'项目变更治理', audit:'审计记录', status:'系统状态' }
const title = computed(() => titles[String(route.params.section)] || String(route.meta.title || '系统管理'))
watch(() => route.path, () => { keyword.value = '' })
</script>
<template>
  <div class="page-heading"><h1>{{ title }}</h1></div>
  <section class="portal-panel scope-panel scope-filter-panel scope-table-panel">
    <h2>查询条件</h2>
    <div class="scope-filter button-layout"><label for="scope-keyword">关键词</label><el-input id="scope-keyword" v-model="keyword" clearable /><el-button type="primary" disabled>查询</el-button><el-button @click="keyword=''">重置</el-button></div>
    <el-table :data="[]" border stripe empty-text="暂无数据"><el-table-column label="编号" width="150"/><el-table-column label="名称" min-width="260"/><el-table-column label="负责人" width="140"/><el-table-column label="状态" width="120"/><el-table-column label="更新时间" width="180"/><el-table-column label="操作" width="120"/></el-table>
  </section>
</template>
<style scoped lang="scss" src="./ScopePage.scss"></style>\n