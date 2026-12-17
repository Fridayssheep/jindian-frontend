<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { draftInternalTaskTemplateVersion, getInternalTaskTemplateDetail, publishInternalTaskTemplate, type InternalTaskTemplateDetail } from '../../services/task/templates'
import { statusLabel as enumStatusLabel, statusTagMeta } from '../../../../shared/labels/statusCatalog'

const route = useRoute()
const detail = ref<InternalTaskTemplateDetail>()
const loading = ref(false)
const error = ref('')
const sourceLabels: Record<string, string> = { TEMPLATE: '模板默认生成', SNAPSHOT: '立项快照生成', FIXED_FLOW: '固定流程生成', MANUAL: '负责人手动新增', EVENT: '业务事件生成', NONE: '无' }
const applicabilityLabels: Record<string, string> = { ALWAYS: '始终适用', CASE_OPEN: '案卷打开时', CASE_ANY: '案卷结束前后均可', BOND_REQUIRED: '需要保证金时', AWARDED: '确认中标后' }
const requiredLabels: Record<string, string> = { REQUIRED: '必须完成', OPTIONAL: '非必须', RESPONSIBLE_CHOICE: '负责人选择', CONDITIONAL_REQUIRED: '适用时必须完成' }

async function load() {
  loading.value = true
  error.value = ''
  try { detail.value = await getInternalTaskTemplateDetail(String(route.params.id)) }
  catch (e) { error.value = e instanceof Error ? e.message : '任务模板读取失败' }
  finally { loading.value = false }
}
async function publish() {
  if (!detail.value) return
  try { await publishInternalTaskTemplate(detail.value.template.templateId, detail.value.template.currentVersion); await load() }
  catch (e) { error.value = e instanceof Error ? e.message : '模板发布失败' }
}
async function editVersion() {
  if (!detail.value) return
  try {
    await draftInternalTaskTemplateVersion(detail.value.template.templateId, detail.value.template.currentVersion,
      detail.value.steps.map(s => ({ sequenceNo: s.sequenceNo, taskType: s.taskType, taskName: s.taskName, requiredDeliverable: s.requiredDeliverable, reviewerAccountId: s.reviewerAccountId, requiredTask: s.requiredTask })),
      detail.value.dependencies.map(d => ({ predecessorSequenceNo: d.predecessorSequenceNo, successorSequenceNo: d.successorSequenceNo, relationType: d.relationType })))
    await load()
  } catch (e) { error.value = e instanceof Error ? e.message : '新建模板版本失败' }
}
onMounted(load)
</script>

<template>
  <div class="template-page" v-loading="loading">
    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
    <template v-if="detail">
      <section class="panel template-header">
        <div><h1>{{ detail.template.templateName }}</h1><p>{{ detail.template.templateCode }} · {{ detail.template.templateKey || '普通任务模板' }}</p></div>
        <el-tag :type="statusTagMeta('bid.taskTemplate', detail.template.status).tone">{{ enumStatusLabel('bid.taskTemplate', detail.template.status) }}</el-tag>
        <span>当前版本 v{{ detail.template.currentVersion }}</span>
      </section>
      <section class="panel">
        <h2>版本记录</h2>
        <el-table :data="detail.versions" stripe>
          <el-table-column prop="versionNo" label="版本" width="90"><template #default="{ row }">v{{ row.versionNo }}</template></el-table-column>
          <el-table-column label="状态" width="120"><template #default="{ row }"><el-tag size="small" :type="statusTagMeta('bid.taskTemplate', row.status).tone">{{ enumStatusLabel('bid.taskTemplate', row.status) }}</el-tag></template></el-table-column>
          <el-table-column prop="createdAt" label="创建时间" />
          <el-table-column prop="publishedAt" label="发布时间" />
        </el-table>
      </section>
      <section class="panel">
        <h2>默认任务</h2>
        <el-table :data="detail.steps" stripe empty-text="当前版本暂无默认任务">
          <el-table-column prop="sequenceNo" label="顺序" width="80" />
          <el-table-column prop="taskType" label="任务类型" width="180" />
          <el-table-column prop="taskName" label="任务名称" min-width="220" />
          <el-table-column prop="requiredDeliverable" label="成果要求" min-width="180" />
          <el-table-column label="是否必需" width="100"><template #default="{ row }">{{ row.requiredTask ? '是' : '否' }}</template></el-table-column>
        </el-table>
      </section>
      <section class="panel">
        <h2>任务类型与新增规则</h2>
        <el-table :data="detail.taskTypePolicies" stripe empty-text="当前版本没有配置任务类型规则">
          <el-table-column prop="taskName" label="任务类型" min-width="190" />
          <el-table-column label="默认数量" width="110"><template #default="{ row }">{{ row.defaultInstanceCount }}</template></el-table-column>
          <el-table-column label="允许追加" width="110"><template #default="{ row }">{{ row.allowAdditional ? '允许' : '不允许' }}</template></el-table-column>
          <el-table-column label="创建来源" min-width="180"><template #default="{ row }">{{ sourceLabels[row.defaultGenerationSource] || row.defaultGenerationSource }}；{{ sourceLabels[row.additionalCreationSource] || row.additionalCreationSource }}</template></el-table-column>
          <el-table-column label="适用条件" min-width="150"><template #default="{ row }">{{ applicabilityLabels[row.applicabilityRule] || row.applicabilityRule }}</template></el-table-column>
          <el-table-column label="必需性" min-width="140"><template #default="{ row }">{{ requiredLabels[row.requiredTaskPolicy] || row.requiredTaskPolicy }}</template></el-table-column>
        </el-table>
      </section>
      <section class="panel">
        <h2>默认步骤依赖</h2>
        <el-table :data="detail.dependencies" stripe empty-text="当前版本没有配置步骤依赖">
          <el-table-column prop="predecessorSequenceNo" label="前置步骤" width="120" />
          <el-table-column prop="successorSequenceNo" label="后置步骤" width="120" />
          <el-table-column prop="relationType" label="关系" />
        </el-table>
      </section>
      <section class="panel">
        <h2>跨实例固定前置</h2>
        <el-table :data="detail.taskTypeDependencies" stripe empty-text="当前版本没有配置跨实例依赖">
          <el-table-column prop="predecessorTaskType" label="前置类型" min-width="180" />
          <el-table-column prop="successorTaskType" label="后置类型" min-width="180" />
          <el-table-column label="适用范围" min-width="160"><template #default="{ row }">{{ row.requiredPredecessorOnly ? '只等待必要任务' : '等待全部适用任务' }}</template></el-table-column>
        </el-table>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./TaskTemplateDetailPage.scss"></style>
