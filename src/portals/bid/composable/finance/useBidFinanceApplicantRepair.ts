import { computed, ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { listInternalFinanceApplicantRepairCandidates, repairInternalFinanceApplicant, type InternalFinanceApplicantRepairCandidate } from '../../services/finance/registrations'
import { type InternalFinanceWorkflow } from '../../services/finance/types'
import type { BidFinanceFlow } from '../../services/financeWorkflowAdapter'

/** 投标请收款共用申请人修复；不扩展到没有该业务授权的门户。 */
export function useBidFinanceApplicantRepair(kind: 'PAYMENT' | 'INCOME', flow: BidFinanceFlow) {
  const client = useQueryClient()
  const applicantRepairTarget = ref<InternalFinanceWorkflow | null>(null), applicantRepairVisible = ref(false), applicantRepairError = ref('')
  const applicantRepairCandidatesQuery = useQuery<InternalFinanceApplicantRepairCandidate[], Error>({
    queryKey: computed(() => ['internal', 'finance', 'applicant-repair-candidates', flow.authorizationKey.value, kind, applicantRepairTarget.value?.id]),
    queryFn: () => listInternalFinanceApplicantRepairCandidates(kind, applicantRepairTarget.value!.id),
    enabled: computed(() => hasInternalSession.value && applicantRepairVisible.value && Boolean(applicantRepairTarget.value)), retry: false,
  })
  const applicantRepairMutation = useMutation(async (input: { applicantAccountId: string; reason: string }) => {
    const row = applicantRepairTarget.value
    if (!row?.allowedActions?.includes('REPAIR_APPLICANT')) throw new Error('当前账号无权修复该记录的申请人归属')
    return repairInternalFinanceApplicant(kind, row.id, { version: row.version, ...input })
  }, { onSuccess: async row => {
    client.setQueryData([...flow.prefix.value, 'record', row.id], row)
    await client.invalidateQueries([...flow.prefix.value, 'records'])
    await client.invalidateQueries([...flow.prefix.value, 'record', row.id])
    applicantRepairVisible.value = false; applicantRepairTarget.value = null
    ElMessage.success('申请人归属已修复')
  }, onError: error => { applicantRepairError.value = error instanceof Error ? error.message : '申请人归属修复失败，请重试' } })
  function openApplicantRepair(row: InternalFinanceWorkflow) {
    if (!row.allowedActions?.includes('REPAIR_APPLICANT')) return
    applicantRepairTarget.value = row; applicantRepairError.value = ''; applicantRepairVisible.value = true
  }
  function submitApplicantRepair(input: { applicantAccountId: string; reason: string }) {
    if (!applicantRepairMutation.isLoading.value) void applicantRepairMutation.mutateAsync(input).catch(() => undefined)
  }
  return { applicantRepairTarget, applicantRepairVisible, applicantRepairError, applicantRepairCandidatesQuery, applicantRepairMutation, openApplicantRepair, submitApplicantRepair }
}
