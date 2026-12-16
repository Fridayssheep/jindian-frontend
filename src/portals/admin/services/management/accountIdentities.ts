import { request, requestVoid, type OrganizationDepartment } from './configuration'
import type { AccountingSubject } from './accounting'

export interface IdentityRole { grantId: string; roleCode: string; departmentId: string | null; dataScope: string; status: string; version: number }
/** 独立角色授权接口的单条授权；与账号工作区表单使用的 roles 分开消费。 */
export interface RoleGrant { grantId: string; departmentId: string | null; roleCode: string; dataScope: string; status: string; version: number }
export interface RoleGrantAccount { accountId: string; username: string; displayName: string; status: string; grants: RoleGrant[] }
export interface PersonRoleGrants { personId: string; accounts: RoleGrantAccount[] }
export interface PreparedAccount { accountId: string; personId: string; username: string; displayName: string; status: string; version: number; roles: IdentityRole[]; financeSubjectId: string | null; brandStatus: string | null; bindingVersion: number }
export interface WorkspacePerson { personId: string; personCode: string; displayName: string; status: string; version: number; membershipId: string | null; membershipVersion: number; accounts: PreparedAccount[] }
export interface Preparation { personId: string; accountId: string | null; username: string | null; financeSubjectId: string | null; outcome: string }
export interface PreparationInput { personId: string; departmentId?: string; financeSubjectId?: string; username: string; password: string; expectedPersonVersion: number; requestKey: string }
export interface WorkspaceAudit { audit_event_id: string; event_type: string; entity_type: string; entity_id: string; actor_id: string; request_id: string; occurred_at: string; detail: string }
export interface BrandAuthorizationConversionPreview {
  accountId: string
  personId: string
  departmentId: string
  subjectId: string
  accountVersion: number
  bindingVersion: number
  departmentVersion: number
  linkVersion: number
  subjectVersion: number
  duties: string[]
}
export interface BrandAuthorizationConversionInput {
  departmentId: string
  expectedAccountVersion: number
  expectedBindingVersion: number
  expectedDepartmentVersion: number
  expectedLinkVersion: number
  expectedSubjectVersion: number
  reason: string
}
const base = '/api/internal/admin/account-identities'
const conversion = (accountId: string) => '/api/internal/admin/accounts/' + encodeURIComponent(accountId) + '/brand-authorization-conversion'
const personRoleGrants = (personId: string) => '/api/internal/admin/persons/' + encodeURIComponent(personId) + '/role-grants'
const roleGrantRevocation = (personId: string, grantId: string) => personRoleGrants(personId) + '/' + encodeURIComponent(grantId) + '/revoke'
export const identityWorkspaceApi = {
  departments: () => request<OrganizationDepartment[]>(base + '/departments'),
  brands: () => request<AccountingSubject[]>(base + '/brands'),
  people: (kind: 'internal' | 'brand', scope: string) => request<WorkspacePerson[]>(base + (kind === 'internal' ? '/department-persons?departmentId=' : '/brand-persons?financeSubjectId=') + encodeURIComponent(scope)),
  administrators: () => request<PreparedAccount[]>(base + '/administrator-accounts'),
  createInternalPerson: (departmentId: string, displayName: string, requestKey: string) => request<Preparation>(base + '/internal-persons', 'POST', { departmentId, displayName, requestKey }),
  createPerson: (financeSubjectId: string, displayName: string, requestKey: string) => request<Preparation>(base + '/brand-persons', 'POST', { financeSubjectId, displayName, requestKey }),
  createAccount: (kind: 'internal' | 'brand', input: PreparationInput) => request<Preparation>(base + '/' + kind + '-accounts', 'POST', input),
  createAdministrator: (input: { displayName: string; username: string; password: string; confirmAdministrator: boolean; requestKey: string }) => request<Preparation>(base + '/administrator-accounts', 'POST', input),
  updateCredentials: (account: PreparedAccount, username: string, newPassword: string) => requestVoid(
    base + '/accounts/' + encodeURIComponent(account.accountId) + '/credentials',
    'PUT',
    { username, ...(newPassword ? { newPassword } : {}), expectedVersion: account.version },
  ),
  grant: (a: PreparedAccount, departmentId: string, roleCode: string) => request<PreparedAccount>(base + '/accounts/' + encodeURIComponent(a.accountId) + '/roles', 'POST', { departmentId, roleCode, expectedVersion: a.version }),
  roleGrants: (personId: string) => request<PersonRoleGrants>(personRoleGrants(personId)),
  revokeRoleGrant: (personId: string, grantId: string, expectedVersion: number) => requestVoid(roleGrantRevocation(personId, grantId), 'POST', { expectedVersion }),
  brandAuthorizationPreview: (accountId: string, departmentId: string) => request<BrandAuthorizationConversionPreview>(conversion(accountId) + '/preview?departmentId=' + encodeURIComponent(departmentId)),
  applyBrandAuthorizationConversion: (accountId: string, input: BrandAuthorizationConversionInput) => request<BrandAuthorizationConversionPreview>(conversion(accountId), 'POST', input),
  audit: () => request<WorkspaceAudit[]>(base + '/audit'),
}
