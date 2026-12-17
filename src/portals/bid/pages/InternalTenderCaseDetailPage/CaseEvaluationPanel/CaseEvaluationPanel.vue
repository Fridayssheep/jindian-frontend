<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { listOrganizationPersons, type OrganizationPerson, type OrganizationPersonPage } from '../../../services/organizationApi'
import { changeCaseEvaluation, readCaseEvaluation, type CaseEvaluation, type CaseEvaluationAction, type CaseScore } from '../../../services/caseEvaluationApi'

const props = defineProps<{
  caseId: string
  departmentId: string
  responsibleAccountId: string | null
  preparedOutcome: string | null
  requiresPreparedOutcome: boolean
  canReadEvaluation: boolean
}>()
const client = useQueryClient()
const query = useQuery<CaseEvaluation, Error>({ queryKey: computed(() => ['internal', 'tender', 'case-evaluation', props.caseId, internalAuthorizationKey()]), queryFn: () => readCaseEvaluation(props.caseId), enabled: computed(() => hasInternalSession.value && Boolean(props.caseId) && props.canReadEvaluation), retry: false })
const model = computed<CaseEvaluation | undefined>(() => query.data.value)
const peopleQuery = useQuery<OrganizationPersonPage, Error>({ queryKey: computed(() => ['internal', 'case-evaluation-people', props.departmentId, internalAuthorizationKey()]), queryFn: () => listOrganizationPersons(props.departmentId, '', 1, 100), enabled: computed(() => hasInternalSession.value && Boolean(props.departmentId) && Boolean(model.value?.manager || model.value?.supervisor)), retry: false })
const people = computed<OrganizationPerson[]>(() => peopleQuery.data.value?.results?.items ?? [])
const selected = ref<string[]>([])
const values = ref<Record<string, number | null>>({})
const outcome = ref(''), reason = ref(''), error = ref('')
const open = computed(() => model.value?.status === 'OPEN')
const pending = computed(() => model.value?.status === 'PENDING_REVIEW')
const ended = computed(() => ['CLOSED_UNWON', 'CLOSED_AWARDED', 'STOPPED'].includes(model.value?.status || ''))
const finalOutcome = computed(() => props.requiresPreparedOutcome ? props.preparedOutcome || '' : outcome.value)
const hasEvaluation = computed(() => Boolean(model.value?.revisions.length))
const options = computed(() => {
  const map = new Map((model.value?.participants ?? []).map(p => [p.personId, p.displayName]))
  people.value.forEach(p => map.set(p.personId, p.displayName))
  return [...map].map(([personId, displayName]) => ({ personId, displayName }))
})
const scoreRows = computed(() => selected.value.map(personId => ({ personId, displayName: options.value.find(p => p.personId === personId)?.displayName || '参与人员' })))
watch([model, () => props.preparedOutcome], ([data, preparedOutcome]) => {
  if (!data) return
  selected.value = data.participants.map(p => p.personId)
  outcome.value = data.outcome || preparedOutcome || ''
  const scores = data.draftScores.length ? data.draftScores : data.revisions[data.revisions.length - 1]?.scores || []
  values.value = Object.fromEntries(scores.map(s => [s.personId, s.points]))
  error.value = ''
}, { immediate: true })
const mutation = useMutation(async (action: CaseEvaluationAction) => {
  if (!model.value) throw new Error('请先读取投标任务')
  const scores: CaseScore[] = selected.value.map(personId => ({ personId, points: values.value[personId] ?? null }))
  await changeCaseEvaluation(props.caseId, action, { expectedVersion: model.value.version, outcome: finalOutcome.value, reason: reason.value, personIds: selected.value, scores }, createUuid())
}, { retry: false })
async function act(action: CaseEvaluationAction) {
  error.value = ''
  try {
    await mutation.mutateAsync(action)
    ElMessage.success('操作已保存')
    await Promise.all([
      client.invalidateQueries(['internal', 'tender']), client.invalidateQueries(['r4', 'work-points']),
      client.invalidateQueries(['r4', 'work-points-summary']),
    ])
    reason.value = ''
  } catch (e) { error.value = e instanceof Error ? e.message : '操作失败，请刷新后重试' }
}
function updateScore(personId: string, value: number | undefined | null) { values.value[personId] = value ?? null }
function outcomeLabel(value: string | null | undefined) { return ({ AWARDED: '中标', UNWON: '未中标', STOPPED: '停标' } as Record<string, string>)[value || ''] || '尚未确定' }
const actions: Record<string, string> = { APPROVED: '验收通过', CORRECTED: '评价更正' }
</script>

<template>
  <section v-if="model?.manager || model?.supervisor" class="panel case-evaluation-panel">
    <h2>一级任务验收与评价</h2>
    <el-skeleton v-if="query.isLoading.value" :rows="3" animated />
    <el-alert v-else-if="query.error.value" type="error" :closable="false" :title="query.error.value instanceof Error ? query.error.value.message : '评价读取失败'" />
    <template v-else-if="model">
      <el-alert v-if="pending" title="待主管验收，参与名单及执行内容已锁定。修改需先撤回或退回。" type="info" :closable="false" />
      <el-alert v-if="ended && !hasEvaluation" title="历史任务无新版评价记录，不自动补造工分。" type="info" :closable="false" />
      <div v-if="pending" class="case-evaluation-outcome">
        <span>提交的一级任务最终结果</span>
        <el-tag size="small" type="info">{{ outcomeLabel(finalOutcome) }}</el-tag>
      </div>
      <el-form label-position="top">
        <el-form-item label="实际参与人员">
          <el-select v-model="selected" multiple filterable placeholder="确认负责人、实际执行人员及协作人员" :disabled="pending || (!open && !(ended && model.supervisor && hasEvaluation)) || !model.manager" :loading="peopleQuery.isFetching.value">
            <el-option v-for="p in options" :key="p.personId" :label="p.displayName" :value="p.personId" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="open && model.manager" label="一级任务最终结果">
          <el-tag v-if="requiresPreparedOutcome && preparedOutcome" size="large" type="info">{{ outcomeLabel(finalOutcome) }}</el-tag>
          <span v-else-if="requiresPreparedOutcome" class="case-evaluation-outcome-pending">待确认结果分支</span>
          <el-select v-else v-model="outcome" placeholder="选择中标、未中标或停标">
            <el-option label="中标" value="AWARDED" />
            <el-option label="未中标" value="UNWON" />
            <el-option label="停标" value="STOPPED" />
          </el-select>
        </el-form-item>
        <el-table :data="scoreRows" row-key="personId">
          <el-table-column prop="displayName" label="参与人员" />
          <el-table-column label="实际工分"><template #default="{ row }">
            <el-input-number v-if="model.supervisor && (pending || ended && hasEvaluation)" :model-value="values[row.personId] ?? undefined" :min="0" :precision="0" :disabled="mutation.isLoading.value" @update:model-value="updateScore(row.personId, $event)" />
            <span v-else>{{ values[row.personId] ?? '尚未评价' }}</span>
          </template></el-table-column>
        </el-table>
        <el-form-item v-if="model.manager || model.supervisor" label="完成情况说明 / 退回或更正原因"><el-input v-model="reason" type="textarea" maxlength="1000" show-word-limit placeholder="补充任务完成情况；停标时请填写原因。" /></el-form-item>
      </el-form>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <div class="case-evaluation-actions button-group">
        <el-button v-if="open && model.manager" type="primary" :loading="mutation.isLoading.value" :disabled="requiresPreparedOutcome && !preparedOutcome" @click="act('completion-submissions')">提交完成与参与名单</el-button>
        <el-button v-if="pending && model.manager" :disabled="mutation.isLoading.value" @click="act('completion-withdrawal')">撤回修改</el-button>
        <template v-if="pending && model.supervisor">
          <el-button :disabled="mutation.isLoading.value" @click="act('evaluation-return')">退回补充</el-button>
          <el-button :disabled="mutation.isLoading.value" @click="act('evaluation-draft')">暂存评价</el-button>
          <el-button type="primary" :loading="mutation.isLoading.value" :disabled="requiresPreparedOutcome && !preparedOutcome" @click="act('evaluation-approval')">提交验收评分并结束</el-button>
        </template>
        <el-button v-if="ended && hasEvaluation && model.supervisor" type="primary" :loading="mutation.isLoading.value" @click="act('evaluation-corrections')">提交名单与评分更正</el-button>
      </div>
      <div v-for="revision in model.revisions" :key="revision.revisionId" class="case-evaluation-history">
        <strong>{{ actions[revision.action] || '评价记录' }}</strong> · {{ new Date(revision.occurredAt).toLocaleString('zh-CN') }}
        <p v-if="revision.reason">{{ revision.reason }}</p>
        <p v-for="p in revision.participants" :key="p.personId">{{ p.displayName }}：{{ revision.scores.find(s => s.personId === p.personId)?.points ?? '尚未评价' }} 分</p>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss" src="./CaseEvaluationPanel.scss"></style>
