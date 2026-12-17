import type { InternalIdentity } from './identityaccess/sessionScope'

type IdentityGrant = InternalIdentity['grants'][number]

/** 按真实BID部门授权；仅保留既有无部门、无类型的BID ALL语义。 */
function isBidDepartmentGrant(grant: IdentityGrant): boolean {
  const typedBid = grant.departmentType === 'BID' && Boolean(grant.departmentId)
  const legacyBidAll = grant.departmentType == null && grant.departmentId == null
    && grant.dataScope === 'ALL'
    && ['BID_STAFF', 'BID_SUPERVISOR', 'FINANCE', 'PROJECT_LIBRARY_ADMIN'].includes(grant.roleCode)
  return (typedBid || legacyBidAll) && ['SELF', 'DEPARTMENT', 'ALL'].includes(grant.dataScope)
}

/** 仅 SYSTEM_ADMIN 且 dataScope=ALL 可越过投标部门授权。 */
export function isSystemAdministrator(identity: InternalIdentity | null): boolean {
  return Boolean(identity?.grants.some(grant => grant.roleCode === 'SYSTEM_ADMIN' && grant.dataScope === 'ALL'))
}

export function identityRoles(identity: InternalIdentity | null): Set<string> {
  return new Set((identity?.grants || []).filter(isBidDepartmentGrant).map(grant => grant.roleCode))
}

export function canAccessMyTasks(identity: InternalIdentity | null): boolean {
  if (isSystemAdministrator(identity)) return true
  const roles = identityRoles(identity)
  // 干事任务入口按单条有效 BID 授权判断，其他部门的兼职主管不能剥夺。
  if (roles.has('BID_STAFF')) return true
  if (!roles.has('FINANCE')) return false
  // 纯主管/项目库管理员仍沿用原规则，不因财务授权进入干事任务入口。
  return !['BID_SUPERVISOR', 'PROJECT_LIBRARY_ADMIN'].some(role => roles.has(role))
}
