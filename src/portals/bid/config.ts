import type { PortalKey, Role } from './types'
export const portalKey: PortalKey = 'bid'
export const portalTitle = { bid: '投标部门系统', admin: '管理控制台', brand: '品牌公司门户' }[portalKey]
export const roleNames: Record<Role, string> = { supervisor: '投标主管', employee: '投标员工', finance: '财务人员', archivist: '项目库管理人员', administrator: '超级管理员', brandFinance: '品牌公司财务' }
export const rolePeople: Record<Role, string> = { supervisor: '林知远', employee: '陈星禾', finance: '周予宁', archivist: '许清和', administrator: '沈亦安', brandFinance: '唐书言' }
export const portalRoles: Record<PortalKey, Role[]> = { bid: ['supervisor', 'employee', 'finance', 'archivist'], admin: ['administrator'], brand: ['brandFinance'] }
export interface Menu { path: string; label: string; group: string; icon: string; staged?: boolean }
export const bidUserManualMenu: Menu = { path: '/user-manual', label: '使用手册', group: '', icon: 'Reading' }
export const bidMenus: Menu[] = [
  { path: '/projects', label: '公共项目', group: '投标管理', icon: 'FolderOpened' },
  { path: '/entrustments', label: '投标委托', group: '投标管理', icon: 'Document' },
  { path: '/tenders', label: '投标任务', group: '投标管理', icon: 'Briefcase', staged: false },
  { path: '/finance', label: '财务事件', group: '财务协同', icon: 'Wallet', staged: true },
  { path: '/finance/payment-requests', label: '请款登记', group: '财务协同', icon: 'CreditCard', staged: true },
  { path: '/finance/income-registrations', label: '收款登记', group: '财务协同', icon: 'Collection', staged: true },
  { path: '/profit', label: '经营分析', group: '财务协同', icon: 'DataAnalysis', staged: true },
  { path: '/people', label: '人员管理', group: '部门管理', icon: 'User' },
  { path: '/account-sets', label: '账套管理', group: '部门管理', icon: 'Wallet' },
]
const adminLabels = ['人员库', '账号与访问', '岗位授权', '组织与门户', '外部主体与联系人', '项目变更治理', '审计记录', '系统状态']
const adminPaths = ['people', 'accounts', 'role-grants', 'organization-portals', 'parties', 'project-changes', 'audit', 'status']
export const menus: Menu[] = portalKey === 'bid' ? bidMenus : portalKey === 'admin' ? [{ path: '/dashboard', label: '首页', group: '', icon: 'House' }, ...adminPaths.map((x, i) => ({ path: `/system/${x}`, label: adminLabels[i]!, group: '系统管理', icon: 'Setting', staged: true }))] : [{ path: '/dashboard', label: '保证金', group: '保证金协作', icon: 'Wallet' }]
