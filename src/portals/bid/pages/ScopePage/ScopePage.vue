<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import SectionHeading from '../../../../shared/components/SectionHeading/SectionHeading.vue'
const route = useRoute()
const title = computed(() => String(route.meta.title || '业务页面'))
const keyword = ref('')
const status = ref('all')
function reset() { keyword.value = ''; status.value = 'all' }
watch(() => route.path, reset)
</script>
<template>
  <div class="scope-page-layout">
    <section class="panel scope-filter-panel">
      <SectionHeading title="查询条件" />
      <div class="filter-row">
        <div class="filter-item search"><label for="scope-keyword">关键词</label><el-input id="scope-keyword" v-model="keyword" clearable /></div>
        <div class="filter-item"><label>状态</label><el-select v-model="status" aria-label="状态"><el-option label="全部状态" value="all" /></el-select></div>
        <div class="filter-actions button-group"><el-button type="primary" :disabled="true">查询</el-button><el-button @click="reset">重置</el-button></div>
      </div>
    </section>
    <section class="panel scope-table-panel">
      <SectionHeading :title="title + '列表'" />
      <el-table :data="[]" border stripe empty-text="暂无数据">
        <el-table-column label="编号" width="150" /><el-table-column label="名称" min-width="260" /><el-table-column label="负责人" width="140" /><el-table-column label="状态" width="120" /><el-table-column label="更新时间" width="180" /><el-table-column label="操作" width="120" />
      </el-table>
      <div class="pagination-row"><el-pagination :total="0" small layout="total, prev, pager, next" /></div>
    </section>
  </div>
</template>
