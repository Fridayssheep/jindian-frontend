<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import { useAdminWorkspaceAccess } from '../../../composable/useAdminWorkspaceAccess'
import { computed, ref } from 'vue'
import { useMutation, useQuery } from 'vue-query'
import { InternalAuthError } from '../../../../../shared/services/internalSession'
import {
  brandOperationsCenterMappingsApi as mappingApi,
  type ProjectOperationsRefreshInput,
  type ProjectOperationsRefreshResult,
} from '../../../services/management/brandOperationsCenterMappings'

const maintenance = useAdminWorkspaceAccess()

const props = defineProps<{ projectId: string; projectName: string; primaryTaskId: string; caseId: string | null }>()
const emit = defineEmits<{ applied: [] }>()
const reason = ref(''), requestKey = ref(''), error = ref(''), needsPreview = ref(false)
const submitted = ref<ProjectOperationsRefreshInput | null>(null)
const result = ref<ProjectOperationsRefreshResult | null>(null)
const query = useQuery(['admin-configuration', 'mapping', 'task-refresh', props.projectId, props.primaryTaskId],
  () => mappingApi.refreshPreview(props.projectId, props.primaryTaskId), {
    retry: false, refetchOnWindowFocus: false, staleTime: 0,
    onSuccess: () => {
      if (submitted.value || result.value) return
      requestKey.value = createUuid()
      reason.value = ''
      needsPreview.value = false
    },
  })
const preview = computed(() => query.isError.value ? null : query.data.value)
const blocked = computed(() => !preview.value || preview.value.blockedReasons.length > 0 || preview.value.mappingVersion === null)
const canApply = computed(() => !blocked.value && !needsPreview.value && !query.isFetching.value
  && !result.value && !!reason.value.trim() && reason.value.trim().length <= 1000)
const applyMutation = useMutation(async () => {
  const current = preview.value
  if (!canApply.value || !current || current.mappingVersion === null) throw new Error('请重新预览并核实阻断原因。')
  if (current.primaryTaskId !== props.primaryTaskId) throw new Error('预览任务与当前任务不一致，请重新预览。')
  if (!submitted.value) submitted.value = {
    primaryTaskId: current.primaryTaskId,
    expectedProjectVersion: current.projectVersion,
    expectedMappingVersion: current.mappingVersion,
    expectedPrimaryTaskVersion: current.primaryTaskVersion,
    sourceFingerprint: current.sourceFingerprint, requestKey: requestKey.value, reason: reason.value.trim(),
  }
  const saved = await mappingApi.refreshProject(props.projectId, submitted.value)
  if (saved.primaryTaskId !== props.primaryTaskId) throw new Error('刷新结果不属于当前任务，请重新预览。')
  return saved
}, {
  onSuccess: value => { result.value = value; error.value = ''; emit('applied') },
  onError: value => {
    error.value = value instanceof Error ? value.message : '刷新未完成，请核实后重试。'
    if (value instanceof InternalAuthError && [400, 403, 409].includes(value.status)) {
      submitted.value = null
      needsPreview.value = true
    }
  },
})
async function repreview() {
  error.value = ''
  submitted.value = null
  result.value = null
  reason.value = ''
  requestKey.value = ''
  needsPreview.value = true
  const fresh = await query.refetch.value()
  if (fresh.isSuccess) {
    requestKey.value = createUuid()
    needsPreview.value = false
  }
}
</script>
<template>
  <section class="project-refresh-panel" data-testid="project-operations-refresh">
    <h3>{{ projectName }}</h3>
    <p class="refresh-intro">当前一级任务：<code>{{ primaryTaskId }}</code><span class="refresh-case">案卷：<code>{{ caseId || '尚未生成案卷' }}</code></span></p>
    <p class="refresh-scope">仅核实并刷新当前一级任务的运营归属，不修改同项目下的其他投标任务。</p>
    <el-alert v-if="query.isError.value" :title="query.error.value instanceof Error ? query.error.value.message : '任务核查失败，请重试。'" type="error" :closable="false" />
    <p v-if="query.isFetching.value" role="status">正在核查…</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-alert v-if="needsPreview" title="预览已失效，请重新核查后提交。" type="warning" :closable="false" />
    <template v-if="preview">
      <dl class="refresh-facts"><dt>品牌公司</dt><dd>{{ preview.brand?.name || '尚未确定' }}</dd><dt>原运营中心</dt><dd>{{ preview.previousOperationsCenter?.name || '尚未关联' }}</dd><dt>目标运营中心</dt><dd>{{ preview.currentOperationsCenter?.name || '没有有效对应关系' }}</dd></dl>
      <div v-if="preview.blockedReasons.length" role="alert" data-testid="project-refresh-blockers"><strong>当前任务不能刷新</strong><ul><li v-for="item in preview.blockedReasons" :key="item">{{ item }}</li></ul></div>
      <details class="refresh-verification">
        <summary>核实依据与办理编号</summary>
        <dl class="refresh-facts">
          <dt>项目版本（仅展示）</dt><dd>{{ preview.projectVersion }}</dd>
          <dt>当前任务版本</dt><dd data-testid="project-refresh-task-version">{{ preview.primaryTaskVersion }}</dd>
          <dt>映射版本</dt><dd>{{ preview.mappingVersion ?? '不可用' }}</dd>
          <template v-if="result"><dt>更新后项目版本</dt><dd data-testid="project-refresh-result-version">{{ result.projectVersion }}</dd><dt>更新后任务版本</dt><dd data-testid="project-refresh-result-task-version">{{ result.primaryTaskVersion }}</dd></template>
          <dt>来源指纹</dt><dd><code data-testid="project-refresh-fingerprint">{{ preview.sourceFingerprint }}</code></dd>
          <dt>本次办理编号</dt><dd><code data-testid="project-refresh-request-key">{{ requestKey }}</code></dd>
        </dl>
      </details>
      <el-form v-if="!blocked && !result" label-position="top" @submit.prevent><el-form-item label="核实与刷新原因"><el-input v-model="reason" aria-label="核实与刷新原因" type="textarea" :rows="3" :maxlength="1000" show-word-limit placeholder="请说明已核实的问题和调整原因，仅调整当前任务" :disabled="!maintenance.ready.value || query.isFetching.value || applyMutation.isLoading.value || !!submitted" /></el-form-item></el-form>
      <p v-if="submitted && error && !needsPreview">上次响应未确认，请重试本次操作。</p>
      <el-alert v-if="result" title="当前任务运营归属已更新" type="success" :closable="false" data-testid="project-refresh-success" />
    </template>
    <div class="mapping-actions button-group"><el-button :loading="query.isFetching.value" @click="repreview" :disabled="!maintenance.ready.value || applyMutation.isLoading.value || (!!submitted && !result)">重新预览当前任务</el-button><el-button v-if="!result" type="primary" :loading="applyMutation.isLoading.value" @click="error = ''; applyMutation.mutate()" :disabled="!maintenance.ready.value || !canApply">{{ submitted ? '重试同一次刷新' : '确认刷新此任务' }}</el-button></div>
  </section>
</template>
<style scoped lang="scss" src="./ProjectOperationsRefreshPanel.scss"></style>
