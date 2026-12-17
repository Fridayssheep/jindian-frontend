<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createInternalTaskTemplate, listInternalTaskTemplates, publishInternalTaskTemplate, type InternalTaskTemplate } from '../../services/task/templates'
import { statusLabel as enumStatusLabel, statusTagMeta } from '../../../../shared/labels/statusCatalog'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../../shared/types/ui/TableRowActions'
const router = useRouter(); const rows = ref<InternalTaskTemplate[]>([]); const status = ref(''); const loading = ref(false); const error = ref(''); const createVisible = ref(false); const createName = ref(''); const creating = ref(false)
async function load() { loading.value = true; error.value = ''; try { rows.value = await listInternalTaskTemplates(status.value || undefined) } catch (e) { error.value = e instanceof Error ? e.message : '任务模板读取失败'; rows.value = [] } finally { loading.value = false } }
function open(row: InternalTaskTemplate) { void router.push(`/business-config/templates/${row.templateId}`) }
async function create() { if (!createName.value.trim()) return; creating.value = true; try { const result = await createInternalTaskTemplate(createName.value.trim(), null, [{ sequenceNo: 1, taskType: 'GENERAL', taskName: '待配置任务步骤', requiredTask: true }]); createVisible.value = false; createName.value = ''; await load(); void router.push(`/business-config/templates/${result.templateId}`) } catch (e) { error.value = e instanceof Error ? e.message : '模板创建失败' } finally { creating.value = false } }
async function publish(row: InternalTaskTemplate) { try { await publishInternalTaskTemplate(row.templateId, row.currentVersion); await load() } catch (e) { error.value = e instanceof Error ? e.message : '模板发布失败' } }
type TemplateActionKey = 'view' | 'edit' | 'publish'
function templateRowActions(row: InternalTaskTemplate): Array<TableRowActionItem & { key: TemplateActionKey }> {
  const actions: Array<TableRowActionItem & { key: TemplateActionKey }> = [
    { key: 'view', label: '查看', emphasis: 'secondary' },
    { key: 'edit', label: '编辑版本', emphasis: 'outline' },
  ]
  if (row.status === 'DRAFT') actions.push({ key: 'publish', label: '发布', emphasis: 'primary' })
  return actions
}
function runTemplateRowAction(row: InternalTaskTemplate, action: TableRowActionItem & { key: TemplateActionKey }) {
  if (action.key === 'publish') return void publish(row)
  open(row)
}
onMounted(load)
</script>
<template>
  <div class="template-page">
    <section class="panel template-toolbar"><div><h1>任务模板</h1></div><div class="template-actions"><el-select v-model="status" placeholder="全部状态" clearable @change="load"><el-option :label="enumStatusLabel('bid.taskTemplate', 'DRAFT')" value="DRAFT"/><el-option :label="enumStatusLabel('bid.taskTemplate', 'PUBLISHED')" value="PUBLISHED"/></el-select><el-button type="primary" @click="createVisible = true">新增模板</el-button></div></section>
    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false"><ActionButton @click="load">重试</ActionButton></el-alert>
    <section class="panel" v-loading="loading"><el-table :data="rows" stripe empty-text="暂无任务模板"><el-table-column prop="templateCode" label="模板编号" width="170"/><el-table-column prop="templateName" label="模板名称" min-width="240"/><el-table-column label="状态" width="120"><template #default="{row}"><el-tag :type="statusTagMeta('bid.taskTemplate', row.status).tone">{{enumStatusLabel('bid.taskTemplate', row.status)}}</el-tag></template></el-table-column><el-table-column label="当前版本" width="110"><template #default="{row}">v{{row.currentVersion}}</template></el-table-column><el-table-column prop="ownerAccountId" label="维护人" min-width="180"/><el-table-column label="操作" width="300"><template #default="{row}"><TableRowActions :actions="templateRowActions(row)" @select="action => runTemplateRowAction(row, action)" /></template></el-table-column></el-table></section>
    <el-dialog v-model="createVisible" title="新增任务模板" width="420px"><el-form @submit.prevent="create"><el-form-item label="模板名称" required><el-input v-model="createName" placeholder="请输入模板名称"/></el-form-item><template #footer><el-button @click="createVisible=false">取消</el-button><el-button type="primary" :loading="creating" @click="create">创建草稿</el-button></template></el-form></el-dialog>
  </div>
</template>
<style scoped lang="scss" src="./TaskTemplateListPage.scss"></style>
