<script setup lang="ts">
import { useRoute } from 'vue-router'
import AccountSetManagement from '../../../../shared/pages/finance/AccountSetManagement/AccountSetManagement.vue'
import { useAccountSetManagement } from '../../../../shared/composable/finance/useAccountSetManagement'
import type { AccountSetManagementFeature } from '../../../../shared/types/finance/AccountSetManagementTypes'
import { operationsDirectoryAdapter } from '../../services/accountSetManagement'
const route = useRoute()
const taskId = typeof route.query.taskId === 'string' ? route.query.taskId : ''
const features: AccountSetManagementFeature[] = [{ key: 'AGENT', label: '品牌公共资料' }, { key: 'OWNER', label: '公共业主' }]
const target = features.find(feature => feature.key === route.query.section)
const initialSelection = target ? { section: target.key, entryId: typeof route.query.entryId === 'string' ? route.query.entryId : undefined } : undefined
const model = useAccountSetManagement({ adapter: operationsDirectoryAdapter(taskId), features, initialSelection })
</script>
<template>
  <section class="operations-directories">
    <el-alert v-if="!taskId" title="如账号没有唯一部门，请从监理任务详情进入公共业主资料，系统将按已授权任务解析常用范围。" type="info" :closable="false" />
    <AccountSetManagement :model="model" :features="features" scope-label="当前授权范围" />
  </section>
</template>
<style scoped lang="scss" src="./AccountSetManagementPage.scss"></style>
