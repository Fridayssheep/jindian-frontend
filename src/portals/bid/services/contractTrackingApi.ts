import { computed, unref, type MaybeRef } from 'vue'
import { useQuery } from 'vue-query'
import { hasInternalSession, internalIdentity } from './identityaccess/sessionScope'
import { requestInternalR4 } from './http/client'
import { type InternalPageSlice } from './http/pagination'

export interface ContractHandoverFact {
  sourceCaseId: string
  sourceCaseCode: string
  projectName: string
  resultId: string
  resultVersion: number
  awarded: boolean
  winningCompanyName: string | null
  awardAmount: number | null
  awardAmountText: string | null
  implementationDepartmentId: string | null
  handoverInfo: string | null
  awardNoticeAttachmentId: string | null
  /** 中标通知书文件柜固定版本；handover 按该版本下载。 */
  awardNoticeDocumentVersionId?: string | null
  resultReviewDecision: string | null
  reviewerAccountId: string | null
  reviewedAt: string | null
  handoverStatus: 'PENDING_HANDOVER' | 'HANDED_OVER'
  handoverActorAccountId: string | null
  handedOverAt: string | null
}

export interface ContractHandoverFilters {
  page: number
  pageSize: number
  keyword?: string
  handoverStatus?: string
  implementationDepartmentId?: string
  caseId?: string
}

const path = '/tender/contract-handover-facts'
const authorizationKey = computed(() => JSON.stringify([
  internalIdentity.value?.accountId,
  internalIdentity.value?.grants.map(grant => [grant.departmentType, grant.roleCode, grant.departmentId, grant.dataScope]),
]))

export function listContractHandoverFacts(params: ContractHandoverFilters): Promise<InternalPageSlice<ContractHandoverFact>> {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) })
  for (const key of ['keyword', 'handoverStatus', 'implementationDepartmentId', 'caseId'] as const) {
    if (params[key]) query.set(key, params[key])
  }
  return requestInternalR4(`${path}?${query}`)
}

export function getContractHandoverFact(caseId: string): Promise<ContractHandoverFact> {
  return requestInternalR4(`${path}/${encodeURIComponent(caseId)}`)
}

export function useContractHandoverFactsQuery(filters: MaybeRef<ContractHandoverFilters>) {
  const current = computed(() => unref(filters))
  return useQuery<InternalPageSlice<ContractHandoverFact>, Error>({
    queryKey: computed(() => ['contract-handover-facts', authorizationKey.value, current.value]),
    queryFn: () => listContractHandoverFacts(current.value),
    enabled: computed(() => hasInternalSession.value),
    retry: false,
  })
}

export function useContractHandoverFactQuery(caseId: MaybeRef<string>) {
  const id = computed(() => unref(caseId))
  return useQuery<ContractHandoverFact, Error>({
    queryKey: computed(() => ['contract-handover-fact', authorizationKey.value, id.value]),
    queryFn: () => getContractHandoverFact(id.value),
    enabled: computed(() => hasInternalSession.value && Boolean(id.value)),
    retry: false,
  })
}
