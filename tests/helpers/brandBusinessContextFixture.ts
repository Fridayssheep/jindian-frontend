import { expect, type Page } from '@playwright/test'
import type { BusinessContext, BusinessDuty } from '../../src/shared/types/identityaccess/businessContext'

export const brandDepartmentId = 'brand-department'
export const brandSubjectId = 'brand-subject'

export function brandContext(overrides: Partial<BusinessContext> = {}): BusinessContext {
  return {
    departmentId: brandDepartmentId,
    departmentName: '测试品牌部',
    departmentType: 'BRAND',
    subjectId: brandSubjectId,
    subjectName: '测试品牌',
    subjectType: 'AGENT',
    departmentVersion: 1,
    linkVersion: 1,
    subjectVersion: 1,
    duties: ['BID_STAFF'],
    ...overrides,
  }
}

export function brandDutiesContext(duties: BusinessDuty[], overrides: Partial<BusinessContext> = {}): BusinessContext {
  return brandContext({ duties, ...overrides })
}

export function brandBankScopeContext(allowedActions = ['READ_ACCOUNTS', 'CREATE_ACCOUNT']) {
  const { departmentId, departmentName, subjectId, subjectName } = brandContext()
  return {
    departmentId: null,
    directoryDepartmentId: departmentId,
    bankAccountScopes: [{ departmentId, departmentName, financeSubjectId: subjectId, financeSubjectName: subjectName, allowedActions }],
  }
}

export function brandIdentity(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'brand-user',
    personId: 'brand-person',
    displayName: '品牌操作员',
    roles: [],
    grants: [{ departmentId: brandDepartmentId, departmentType: 'BRAND', roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT' }],
    ...overrides,
  }
}

export async function installBrandSession(
  page: Page,
  contexts: BusinessContext[] = [brandContext()],
  identity: Record<string, unknown> = brandIdentity(),
) {
  await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: contexts }))
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: identity }))
}

export function expectBusinessDepartmentHeader(request: { headers(): Record<string, string> }, departmentId = brandDepartmentId) {
  expect(request.headers()['x-jindian-business-department-id']).toBe(departmentId)
}
