<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import { computed, ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { listOrganizationPersons, type OrganizationPerson, type OrganizationPersonPage } from '../../../services/organizationApi'
import { changeCaseEvaluation } from '../../../services/caseEvaluationApi'

const props = defineProps<{
  caseId: string
  departmentId: string
  responsibleAccountId: string | null
  canTransfer: boolean
  caseVersion: number
}>()
const client = useQueryClient()
const canTransfer = computed(() => props.canTransfer)
const peopleQuery = useQuery<OrganizationPersonPage, Error>({
  queryKey: computed(() => ['internal', 'case-evaluation-people', props.departmentId, internalAuthorizationKey()]),
  queryFn: () => listOrganizationPersons(props.departmentId, '', 1, 100),
  enabled: computed(() => hasInternalSession.value && Boolean(props.departmentId) && canTransfer.value),
  retry: false,
})
const availablePeople = computed<OrganizationPerson[]>(() => (peopleQuery.data.value?.results.items ?? [])
  .filter((person: OrganizationPerson) => person.status === 'ACTIVE' && person.accountId && person.accountId !== props.responsibleAccountId))
const newOwner = ref('')
const error = ref('')
const mutation = useMutation(async () => {
  if (!canTransfer.value) throw new Error('当前账号无权转交一级任务负责人。')
  if (!newOwner.value) throw new Error('请选择新负责人。')
  await changeCaseEvaluation(props.caseId, 'responsibility-transfer', {
    expectedVersion: props.caseVersion,
    responsibleAccountId: newOwner.value,
  }, createUuid())
}, {
  retry: false,
  onSuccess: async () => {
    error.value = ''
    newOwner.value = ''
    await client.invalidateQueries(['internal', 'tender'])
    ElMessage.success('一级任务负责人已转交。')
  },
})

async function transferResponsibility() {
  error.value = ''
  try {
    await mutation.mutateAsync()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '转交失败，请刷新后重试。'
  }
}
</script>

<template>
  <section v-if="canTransfer" class="panel case-detail-section case-responsibility-transfer" data-testid="case-responsibility-transfer">
    <header class="case-section-heading">
      <div>
        <h2>一级任务负责人调整</h2>
        <p>转交后，新负责人接管本任务管理权；原负责人不再拥有管理权。</p>
      </div>
    </header>
    <el-alert v-if="error" type="error" :closable="false" :title="error" />
    <div class="case-responsibility-transfer__controls">
      <el-select
        v-model="newOwner"
        filterable
        clearable
        placeholder="选择新负责人"
        :loading="peopleQuery.isFetching.value"
        :disabled="mutation.isLoading.value"
      >
        <el-option v-for="person in availablePeople" :key="person.personId" :label="person.displayName" :value="person.accountId!" />
      </el-select>
      <el-button type="primary" :disabled="!newOwner || mutation.isLoading.value" :loading="mutation.isLoading.value" @click="transferResponsibility">
        转交一级任务负责人
      </el-button>
    </div>
  </section>
</template>

<style scoped lang="scss" src="./CaseResponsibilityTransferPanel.scss"></style>
