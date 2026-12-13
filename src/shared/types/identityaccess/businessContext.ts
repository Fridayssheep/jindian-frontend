/** 受保护业务目标；候选、职责与版本均由后端按当前门户会话返回。 */
export type BusinessDepartmentType = 'BRAND' | 'BID' | 'OPERATIONS_CENTER'
export type BusinessDuty = 'BID_STAFF' | 'BID_SUPERVISOR' | 'FINANCE'

export interface BusinessContext {
  departmentId: string
  departmentName: string
  departmentType: BusinessDepartmentType | string
  subjectId: string
  subjectName: string
  subjectType: 'AGENT' | string
  departmentVersion: number
  linkVersion: number
  subjectVersion: number
  duties: BusinessDuty[] | string[]
}

export const BUSINESS_DEPARTMENT_HEADER = 'X-Jindian-Business-Department-Id'

/** 仅作资源选择，不携带角色或授权结论。 */
export function withBusinessDepartmentHeader(init: RequestInit | undefined, departmentId: string): RequestInit {
  const headers = new Headers(init?.headers)
  headers.set(BUSINESS_DEPARTMENT_HEADER, departmentId)
  return { ...init, headers }
}

export function businessContextFingerprint(context: BusinessContext): string {
  return JSON.stringify([
    context.departmentId,
    context.departmentType,
    context.subjectId,
    context.departmentVersion,
    context.linkVersion,
    context.subjectVersion,
    [...(context.duties || [])].sort(),
  ])
}

export function businessContextsFingerprint(contexts: readonly BusinessContext[]): string {
  return JSON.stringify(contexts.map(businessContextFingerprint).sort())
}

/** 单候选可自动选择；多候选必须显式选择；已失效选择不回退到第一个候选。 */
export function resolveBusinessContextSelection(
  contexts: readonly BusinessContext[],
  selectedDepartmentId: string,
): { selected: BusinessContext | null; requiresSelection: boolean; selectionInvalid: boolean } {
  const selected = contexts.find(context => context.departmentId === selectedDepartmentId) || null
  return {
    selected,
    requiresSelection: contexts.length > 1 && !selected,
    selectionInvalid: Boolean(selectedDepartmentId) && !selected,
  }
}
