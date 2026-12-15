import type { InternalIdentity } from '../../src/shared/services/internalSession'

export interface WorkspaceCapabilitiesFixture {
  allowedActions: string[]
  defaultWorkspace: string | null
}

const BID_ROLES = new Set(['BID_STAFF', 'BID_SUPERVISOR', 'FINANCE', 'PROJECT_LIBRARY_ADMIN'])
const VALID_SCOPES = new Set(['SELF', 'DEPARTMENT', 'ALL'])

/** 测试夹具：按后端 WorkspaceCapabilitiesService 同口径构造默认响应；验证服务端裁决优先时请直接传显式 allowedActions。 */
export function bidWorkspaceCapabilitiesFor(
  identity: Pick<InternalIdentity, 'grants'>,
  selectedDepartmentId?: string | null,
): WorkspaceCapabilitiesFixture {
  const grants = identity.grants || []
  const admin = grants.some(grant => grant.roleCode === 'SYSTEM_ADMIN' && grant.dataScope === 'ALL')
  const portalBidGrants = grants.filter(grant => {
    if (!BID_ROLES.has(grant.roleCode) || !VALID_SCOPES.has(grant.dataScope)) return false
    return (grant.departmentType === 'BID' && Boolean(grant.departmentId))
      || (grant.departmentType == null && grant.departmentId == null && grant.dataScope === 'ALL')
  })
  const portalRoles = new Set(portalBidGrants.map(grant => grant.roleCode))
  const hasPortalStaff = admin || portalRoles.has('BID_STAFF')
  const hasPortalSupervisor = admin || portalRoles.has('BID_SUPERVISOR')
  const hasPortalFinance = admin || portalRoles.has('FINANCE')
  const hasPortalProjectLibrary = admin || portalRoles.has('PROJECT_LIBRARY_ADMIN')
  const hasPortalBidWorkbench = hasPortalStaff || hasPortalSupervisor || hasPortalFinance
  const hasAnyPortalBidEntry = hasPortalBidWorkbench || hasPortalProjectLibrary

  const department = selectedDepartmentId?.trim() || ''
  const scopedBidGrants = department
    ? portalBidGrants.filter(grant => grant.departmentId === department || grant.dataScope === 'ALL')
    : portalBidGrants
  const scopedRoles = new Set(scopedBidGrants.map(grant => grant.roleCode))
  const hasScopedDepartmentGrant = scopedBidGrants.some(grant => grant.dataScope === 'DEPARTMENT')
  const hasScopedStaff = admin || scopedRoles.has('BID_STAFF')
  const hasScopedSupervisor = admin || scopedRoles.has('BID_SUPERVISOR')
  const hasScopedFinance = admin || scopedRoles.has('FINANCE')
  const hasScopedBidWorkbench = hasScopedStaff || hasScopedSupervisor || hasScopedFinance

  const actions: string[] = []
  if (hasAnyPortalBidEntry) actions.push('OPEN_PROJECTS', 'OPEN_FILING_TASKS', 'OPEN_USER_MANUAL')
  if (admin || grants.some(grant => grant.roleCode === 'PROJECT_LIBRARY_ADMIN')) actions.push('CREATE_PROJECT')
  if (hasPortalBidWorkbench) actions.push('OPEN_ENTRUSTMENTS', 'OPEN_TENDERS', 'OPEN_DOCUMENTS')
  if (admin || portalRoles.has('BID_STAFF') || (portalRoles.has('FINANCE') && !portalRoles.has('BID_SUPERVISOR') && !portalRoles.has('PROJECT_LIBRARY_ADMIN'))) {
    actions.push('OPEN_MY_TASKS')
  }
  if (hasScopedBidWorkbench) actions.push('OPEN_PEOPLE', 'OPEN_FINANCE_WORKSPACE')
  if (admin || hasScopedDepartmentGrant) actions.push('OPEN_ACCOUNT_SET', 'OPEN_PARTY_DIRECTORY')
  if (hasScopedFinance) actions.push('OPEN_FINANCE_EVENTS', 'OPEN_INCOME_CONFIRMATION')
  if (hasScopedSupervisor || hasScopedFinance) actions.push('OPEN_FINANCE_LEDGER', 'OPEN_OBLIGATIONS', 'READ_FINANCE_DISPOSITION_QUEUE')

  const defaultWorkspace = !admin && hasScopedFinance
    ? '/finance'
    : actions.includes('OPEN_ENTRUSTMENTS')
      ? '/entrustments/data'
      : actions.includes('OPEN_PROJECTS')
        ? '/projects'
        : null
  return { allowedActions: actions, defaultWorkspace }
}

export function operationsWorkspaceCapabilities(admitted = true): WorkspaceCapabilitiesFixture {
  return {
    allowedActions: admitted ? ['OPEN_OPERATIONS_WORKSPACE'] : [],
    defaultWorkspace: admitted ? '/supervision' : null,
  }
}

export function adminWorkspaceCapabilities(admitted = true): WorkspaceCapabilitiesFixture {
  return {
    allowedActions: admitted ? ['OPEN_ADMIN_WORKSPACE'] : [],
    defaultWorkspace: admitted ? '/system/people' : null,
  }
}
