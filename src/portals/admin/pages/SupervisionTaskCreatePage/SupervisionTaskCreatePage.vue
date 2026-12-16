<script setup lang="ts">
import { createUuid } from '../../../../shared/createUuid'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import PageHeading from '../../../../shared/components/PageHeading/PageHeading.vue'
import { useAdminWorkspaceAccess } from '../../composable/useAdminWorkspaceAccess'
import { supervisionTasksApi, type CreateSupervisionTaskInput, type SupervisionCreationProject, type SupervisionCreationResult } from '../../services/management/supervisionTasks'

const workspace = useAdminWorkspaceAccess()
const client = useQueryClient()
const context = useQuery(['admin-configuration', 'supervision', 'creation-context'], supervisionTasksApi.creationContext, {
  enabled: workspace.admitted, retry: false, refetchOnWindowFocus: false,
})
const projectId = ref('')
const sourceId = ref('')
const responsibleAccountId = ref('')
const templateId = ref('')
const requestKey = ref<string>(createUuid())
const requestFingerprint = ref('')
const error = ref('')
const result = ref<SupervisionCreationResult | null>(null)
const createdSourceId = ref('')
const projects = computed<SupervisionCreationProject[]>(() => context.data.value?.projects || [])
const selectedProject = computed(() => projects.value.find(project => project.id === projectId.value) || null)
const sources = computed(() => selectedProject.value?.handoverSources || [])
const selectedSource = computed(() => sources.value.find(source => source.sourceTenderPrimaryTaskId === sourceId.value) || null)
const canCreate = computed(() => !!selectedProject.value && !!selectedSource.value && !createMutation.isLoading.value)
const canSubmit = computed(() => workspace.ready.value && canCreate.value && (context.data.value?.allowedActions || []).includes('CREATE'))
const loading = computed(() => context.isFetching.value)

watch(projectId, () => { sourceId.value = '' })

function input(): CreateSupervisionTaskInput {
  const project = selectedProject.value
  const source = selectedSource.value
  if (!project || !source) throw new Error('请选择项目和未承接的投标移交来源。')
  return {
    projectId: project.id,
    sourceTenderPrimaryTaskId: source.sourceTenderPrimaryTaskId,
    responsibleAccountId: responsibleAccountId.value || null,
    templateId: templateId.value || null,
    expectedProjectVersion: project.version,
    expectedHandoverVersion: source.expectedHandoverVersion,
    requestKey: requestKey.value,
  }
}
const createMutation = useMutation((body: CreateSupervisionTaskInput) => supervisionTasksApi.create(body), {
  retry: false,
  onSuccess: (value, variables) => {
    result.value = value
    createdSourceId.value = variables.sourceTenderPrimaryTaskId
    error.value = ''
    sourceId.value = ''
    responsibleAccountId.value = ''
    templateId.value = ''
    requestKey.value = createUuid()
    requestFingerprint.value = ''
    void client.invalidateQueries(['admin-configuration', 'supervision', 'creation-context'])
  },
  onError: value => { error.value = value instanceof Error ? value.message : '监理任务创建失败，请刷新后重试。' },
})
async function submit() {
  if (!canSubmit.value) return
  error.value = ''
  try {
    const body = input()
    const fingerprint = JSON.stringify({ ...body, requestKey: '' })
    if (requestFingerprint.value !== fingerprint) {
      requestKey.value = createUuid()
      requestFingerprint.value = fingerprint
    }
    await createMutation.mutateAsync({ ...body, requestKey: requestKey.value })
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '监理任务创建失败，请刷新后重试。'
  }
}
</script>
<template>
  <main class="admin-management-page supervision-create-page">
    <PageHeading title="创建监理任务" />
    <p v-if="workspace.identity.isLoading.value" role="status">正在核验管理员授权…</p>
    <el-alert v-else-if="!workspace.admitted.value" title="需要具有全局范围的超级管理员授权，当前账号无法创建监理任务。" type="error" :closable="false" />
    <template v-else>
      <el-alert v-if="context.error.value" :title="context.error.value instanceof Error ? context.error.value.message : '创建上下文读取失败，请重试。'" type="error" :closable="false" />
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <el-alert v-if="result" type="success" :closable="false" data-testid="supervision-create-success">
        已创建监理任务 {{ result.task.code }}；来源 {{ createdSourceId }} 不再出现在可承接列表。
      </el-alert>
      <fieldset class="admin-maintenance" :disabled="!workspace.ready.value" :inert="!workspace.ready.value">
      <section class="admin-resource">
        <el-alert v-if="context.isSuccess.value && projects.length === 0" title="当前没有具备未承接投标移交来源的项目。" type="info" :closable="false" />
        <div>
          <h2>01 选择未承接的投标移交来源</h2>
          <p>必须显式选择一个项目下的未承接来源；即使只有一个来源，也不会自动带入项目唯一投标任务。</p>
        </div>
        <el-form label-position="top" class="admin-inline-form" :disabled="!workspace.ready.value || loading || createMutation.isLoading.value">
          <div class="admin-form-grid">
            <el-form-item label="项目" required>
              <el-select v-model="projectId" filterable aria-label="选择监理项目" placeholder="选择存在可承接来源的项目" :loading="loading">
                <el-option v-for="project in projects" :key="project.id" :value="project.id" :label="project.name" />
              </el-select>
            </el-form-item>
            <el-form-item label="投标移交来源" required>
              <el-select v-model="sourceId" filterable aria-label="选择未承接的投标移交来源" :disabled="!selectedProject" placeholder="请选择本任务的真实来源">
                <el-option v-for="source in sources" :key="source.sourceTenderPrimaryTaskId" :value="source.sourceTenderPrimaryTaskId" :label="`${source.sourceTenderPrimaryTaskId} · 案卷 ${source.sourceTenderCaseId || '未生成'} · 移交版本 ${source.expectedHandoverVersion}`" />
              </el-select>
            </el-form-item>
            <el-form-item label="监理任务负责人">
              <el-select v-model="responsibleAccountId" filterable clearable aria-label="选择监理任务负责人" placeholder="默认当前管理员">
                <el-option v-for="account in context.data.value?.responsibleAccounts || []" :key="account.id" :value="account.id" :label="account.name" />
              </el-select>
            </el-form-item>
            <el-form-item label="任务模板">
              <el-select v-model="templateId" filterable clearable aria-label="选择监理任务模板" placeholder="使用默认已发布模板">
                <el-option v-for="template in context.data.value?.templates || []" :key="template.templateId" :value="template.templateId" :label="`${template.templateName} · v${template.currentVersion}`" />
              </el-select>
            </el-form-item>
          </div>
          <dl v-if="selectedSource" class="supervision-source-facts">
            <dt>来源投标任务</dt><dd>{{ selectedSource.sourceTenderPrimaryTaskId }}</dd>
            <dt>来源案卷</dt><dd>{{ selectedSource.sourceTenderCaseId || '尚未生成案卷' }}</dd>
            <dt>来源任务版本</dt><dd>{{ selectedSource.sourceTaskVersion }}</dd>
            <dt>就绪版本</dt><dd>{{ selectedSource.expectedHandoverVersion }}</dd>
            <dt>中标金额</dt><dd>{{ selectedSource.awardAmount == null ? '未提供' : `${selectedSource.awardAmount} 元` }}</dd>
            <dt>移交时间</dt><dd>{{ selectedSource.handoverAt }}</dd>
          </dl>
          <footer class="admin-form-actions">
            <el-button type="primary" :loading="createMutation.isLoading.value" :disabled="!canSubmit" @click="submit">创建监理任务</el-button>
          </footer>
        </el-form>
      </section>
      </fieldset>
    </template>
  </main>
</template>
<style scoped lang="scss" src="./SupervisionTaskCreatePage.scss"></style>
