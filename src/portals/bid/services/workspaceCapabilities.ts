import type { WorkspaceCapabilities } from './identityaccess/sessionScope'

const RETIRED_PREFIXES = [
  '/dashboard',
  '/messages',
  '/contracts',
  '/profit',
  '/finance/invoice-application',
  '/finance/invoice-review',
  '/finance/invoice-department-review',
]

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`)
}

/** 将投标门户路由路径映射到后端 workspace-capabilities 语义动作，不在前端按角色表复算。 */
export function requiredActionForBidPath(rawPath: string): string | 'DENIED' {
  const path = rawPath.split('?')[0] || rawPath
  if (RETIRED_PREFIXES.some(prefix => matchesPrefix(path, prefix))) return 'DENIED'
  if (matchesPrefix(path, '/account-sets')) return 'OPEN_ACCOUNT_SET'
  if (matchesPrefix(path, '/documents')) return 'OPEN_DOCUMENTS'
  if (path === '/user-manual') return 'OPEN_USER_MANUAL'
  if (matchesPrefix(path, '/finance')) {
    if (path === '/finance') return 'OPEN_FINANCE_EVENTS'
    if (/^\/finance\/obligations\/[^/]+$/.test(path)) return 'OPEN_FINANCE_WORKSPACE'
    if (path === '/finance/ledger/obligations') return 'OPEN_OBLIGATIONS'
    if (path === '/finance/ledger') return 'OPEN_FINANCE_LEDGER'
    if (/^\/finance\/settlements(?:\/.*)?$/.test(path)) return 'OPEN_FINANCE_WORKSPACE'
    if (/^\/finance\/payment-requests\/invoice-review(?:\/[^/]+)?$/.test(path)
      || /^\/finance\/payment-requests\/finance-review(?:\/[^/]+)?$/.test(path)) return 'OPEN_FINANCE_EVENTS'
    if (/^\/finance\/income-registrations\/confirmation(?:\/[^/]+)?$/.test(path)) return 'OPEN_INCOME_CONFIRMATION'
    if (/^\/finance\/income-registrations\/all(?:\/[^/]+)?$/.test(path)) return 'OPEN_FINANCE_EVENTS'
    if (/^\/finance\/payment-requests\/review(?:\/[^/]+)?$/.test(path)
      || /^\/finance\/income-registrations\/review(?:\/[^/]+)?$/.test(path)
      || /^\/finance\/payment-requests\/payment-confirmation(?:\/[^/]+)?$/.test(path)
      || /^\/finance\/payment-requests(?:\/data|\/[^/]+)?$/.test(path)
      || /^\/finance\/income-registrations(?:\/data|\/[^/]+)?$/.test(path)) return 'OPEN_FINANCE_WORKSPACE'
    return 'DENIED'
  }
  if (matchesPrefix(path, '/projects/filing-tasks') || matchesPrefix(path, '/filing-tasks')) return 'OPEN_FILING_TASKS'
  if (matchesPrefix(path, '/projects')) return 'OPEN_PROJECTS'
  if (matchesPrefix(path, '/people') || matchesPrefix(path, '/work-points')) return 'OPEN_PEOPLE'
  if (matchesPrefix(path, '/entrustments')) return 'OPEN_ENTRUSTMENTS'
  if (matchesPrefix(path, '/tenders') || matchesPrefix(path, '/task-management') || path.startsWith('/tasks/')) return 'OPEN_TENDERS'
  if (path === '/tasks') return 'OPEN_MY_TASKS'
  return 'DENIED'
}

export function isStagedOrRetiredBidPath(rawPath: string): boolean {
  return requiredActionForBidPath(rawPath) === 'DENIED'
}

export function canAccessBidWorkspacePath(rawPath: string, capabilities: WorkspaceCapabilities | null): boolean {
  const required = requiredActionForBidPath(rawPath)
  if (required === 'DENIED') return false
  return capabilities?.allowedActions.includes(required) === true
}
