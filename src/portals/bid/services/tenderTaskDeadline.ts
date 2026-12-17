import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { getInternalTenderCaseSnapshot } from './task/tenderTasks'
import { hasInternalSession } from './identityaccess/sessionScope'
import { type InternalTenderCaseSnapshot } from './task/tenderTaskTypes'
import { internalAuthorizationKey } from './internalTenderQueries'

/** 只读取已提交案卷快照，不把默认计划时间当作已保存事实。 */
export function useTenderTaskDeadlines(caseIds: Ref<string[]>) {
  const ids = computed(() => [...new Set(caseIds.value.filter(Boolean))].sort())
  return useQuery<Record<string, InternalTenderCaseSnapshot>, Error>({
    queryKey: computed(() => ['internal', 'tender', 'business-deadlines', internalAuthorizationKey(), ...ids.value]),
    queryFn: async () => Object.fromEntries(await Promise.all(ids.value.map(async id => {
      const snapshot = (await getInternalTenderCaseSnapshot(id)).snapshot
      if (snapshot.caseId !== id || [snapshot.bondDeadline, snapshot.openingDeadline].some(value => value && !Number.isFinite(Date.parse(value))))
        throw new Error('业务截止日期来源无效，请刷新后重试。')
      return [id, snapshot]
    }))),
    enabled: computed(() => hasInternalSession.value && ids.value.length > 0),
    retry: false,
  })
}

export function tenderTaskDeadline(taskType: string, snapshot?: Pick<InternalTenderCaseSnapshot, 'bondDeadline' | 'openingDeadline'>): string | null {
  // 2026-10-27 用户确认：开标后结果、移交、回收、结算、报销除外。
  if (['OPENING_RESULT', 'RESULT_HANDOVER', 'BOND_REFUND', 'PERFORMANCE_BOND_REFUND', 'TENDER_SETTLEMENT', 'SETTLEMENT', 'EXPENSE_REIMBURSEMENT'].includes(taskType)) return null
  const values = [snapshot?.openingDeadline, ...(taskType === 'BOND_PAYMENT' ? [snapshot?.bondDeadline] : [])]
    .filter((value): value is string => Boolean(value) && Number.isFinite(Date.parse(value!)))
  return values.sort((a, b) => Date.parse(a) - Date.parse(b))[0] || null
}

export function taskDeadlineError(endAt: string, deadline: string | null): string | undefined {
  if (deadline && Date.parse(endAt) > Date.parse(deadline)) return '任务结束时间不能晚于业务截止日期。'
  return undefined
}
