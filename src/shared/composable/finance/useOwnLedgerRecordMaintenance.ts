import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import type { OwnLedgerApi, BrandFinanceRecord } from '../../types/finance/OwnLedgerApi'

/** 仅消费服务器动作与门户能力；慢响应不能影响新的主体或记录。 */
export function useOwnLedgerRecordMaintenance(api: OwnLedgerApi, authorizationKey: Ref<string>, cacheKey: string, canWrite: () => boolean,
  lifecycleKey: Readonly<Ref<string>>, onRemoved: (row: BrandFinanceRecord) => void) {
  const client = useQueryClient()
  const repairTarget = ref<BrandFinanceRecord | null>(null), repairVisible = ref(false), maintenanceError = ref('')
  let repairAttempt = 0
  let mounted = true
  onBeforeUnmount(() => { mounted = false })
  const current = (scope: string) => mounted && Boolean(scope) && scope === authorizationKey.value && canWrite()
  watch([authorizationKey, lifecycleKey], () => { repairAttempt++; repairVisible.value = false; repairTarget.value = null; maintenanceError.value = '' }, { flush: 'sync' })
  watch(repairVisible, visible => { if (!visible) repairAttempt++ }, { flush: 'sync' })
  const repairCandidates = useQuery({
    queryKey: computed(() => [cacheKey, 'finance', authorizationKey.value, 'applicant-repair', repairTarget.value?.kind, repairTarget.value?.id]),
    queryFn: () => api.listBrandApplicantRepairCandidates(repairTarget.value!.kind, repairTarget.value!.id),
    enabled: computed(() => repairVisible.value && Boolean(repairTarget.value && authorizationKey.value)), retry: false,
  })
  const maintenanceMutation = useMutation(async (input: { row: BrandFinanceRecord; action: 'DELETE' | 'REPAIR_APPLICANT'; applicantAccountId?: string; reason?: string; scope: string; lifecycle: string; attempt?: number }) => {
    if (!inputCurrent(input)) throw new Error('当前办理上下文已变化，请重新操作。')
    const row = await api.getBrandFinanceRecord(input.row.kind, input.row.id)
    if (!inputCurrent(input)) throw new Error('当前办理上下文已变化，请重新操作。')
    if (!row.allowedActions.includes(input.action)) throw new Error('当前记录已没有此操作权限，请刷新后重试。')
    if (row.version !== input.row.version) throw new Error('记录已被更新，请刷新后重新核对。')
    if (input.action === 'DELETE') await api.deleteBrandFinance(row.kind, row.id, row.version || 0)
    else await api.repairBrandFinanceApplicant(row.kind, row.id, { version: row.version || 0, applicantAccountId: input.applicantAccountId || '', reason: input.reason || '' })
  }, {
    retry: false,
    onSuccess: async (_, input) => {
      if (!current(input.scope)) return
      await refresh(input.scope)
      if (!inputCurrent(input)) return
      if (input.action === 'DELETE') onRemoved(input.row)
      else { repairVisible.value = false; repairTarget.value = null }
      ElMessage.success(input.action === 'DELETE' ? '登记已删除' : '申请人归属已修复')
    },
    onError: async (error, input) => {
      if (!current(input.scope)) return
      await refresh(input.scope)
      if (inputCurrent(input)) maintenanceError.value = api.financeError(error)
    },
  })
  function inputCurrent(input: { scope: string; lifecycle: string; attempt?: number }) {
    return current(input.scope) && input.lifecycle === lifecycleKey.value && (input.attempt === undefined || input.attempt === repairAttempt)
  }
  async function refresh(scope: string) {
    await Promise.all([
      client.invalidateQueries(['internal', 'finance-workflows', cacheKey, scope]),
      client.invalidateQueries([cacheKey, 'finance', scope]),
      client.invalidateQueries([cacheKey, 'finance', 'task-registration-availability', scope]),
      client.invalidateQueries([cacheKey, 'task-assistance', scope]),
    ])
  }
  async function removeRecord(row: BrandFinanceRecord) {
    if (!canWrite() || maintenanceMutation.isLoading.value || !row.allowedActions.includes('DELETE')) return
    const scope = authorizationKey.value, lifecycle = lifecycleKey.value
    try { await ElMessageBox.confirm('确定删除此登记吗？删除后将从列表移除。', '删除登记', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }) } catch { return }
    if (!inputCurrent({ scope, lifecycle }) || maintenanceMutation.isLoading.value) return
    maintenanceError.value = ''
    maintenanceMutation.mutate({ row, action: 'DELETE', scope, lifecycle })
  }
  function openApplicantRepair(row: BrandFinanceRecord) {
    if (!canWrite() || !row.allowedActions.includes('REPAIR_APPLICANT')) return
    repairAttempt++
    repairTarget.value = row; repairVisible.value = true; maintenanceError.value = ''
  }
  function submitApplicantRepair(input: { applicantAccountId: string; reason: string }) {
    if (!repairTarget.value || maintenanceMutation.isLoading.value) return
    maintenanceError.value = ''
    maintenanceMutation.mutate({ row: repairTarget.value, action: 'REPAIR_APPLICANT', scope: authorizationKey.value, lifecycle: lifecycleKey.value, attempt: repairAttempt, ...input })
  }
  return { repairTarget, repairVisible, repairCandidates, maintenanceError, maintenanceMutation, removeRecord, openApplicantRepair, submitApplicantRepair }
}
