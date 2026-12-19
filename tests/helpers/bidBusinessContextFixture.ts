import { expect, type Page } from '@playwright/test'
import type { BusinessContext, BusinessDuty } from '../../src/shared/types/identityaccess/businessContext'

export const bidDepartmentA = 'bid-department-a'
export const bidDepartmentB = 'bid-department-b'
export const bidSubjectA = 'bid-subject-a'
export const bidSubjectB = 'bid-subject-b'

export function bidContext(overrides: Partial<BusinessContext> = {}): BusinessContext {
  return {
    departmentId: bidDepartmentA,
    departmentName: '投标一部',
    departmentType: 'BID',
    subjectId: bidSubjectA,
    subjectName: '投标主体甲',
    subjectType: 'INTERNAL_DEPARTMENT',
    departmentVersion: 1,
    linkVersion: 1,
    subjectVersion: 1,
    duties: ['BID_STAFF'],
    ...overrides,
  }
}

export function bidDutiesContext(duties: BusinessDuty[], overrides: Partial<BusinessContext> = {}): BusinessContext {
  return bidContext({ duties, ...overrides })
}

export function bidIdentity(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'bid-user',
    personId: 'bid-person',
    displayName: '投标办理人员',
    roles: [],
    grants: [{ departmentId: bidDepartmentA, departmentType: 'BID', roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT' }],
    ...overrides,
  }
}

export function bidAdministrator(overrides: Record<string, unknown> = {}) {
  return bidIdentity({
    accountId: 'bid-admin',
    personId: 'bid-admin-person',
    displayName: '投标代办管理员',
    grants: [{ departmentId: null, departmentType: null, roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }],
    ...overrides,
  })
}

/** 注册在业务 catch-all 之后，确保候选接口优先于测试内的默认空响应。 */
export async function installBidBusinessContexts(page: Page, contexts: BusinessContext[]) {
  await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: contexts }))
}

export function expectBidDepartmentHeader(request: { headers(): Record<string, string> }, departmentId: string) {
  expect(request.headers()['x-jindian-business-department-id']).toBe(departmentId)
}
