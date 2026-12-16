export const adminWorkspaces = [
  { path: '/supervision/create', label: '创建监理任务', group: '业务办理', groupIcon: 'Briefcase', icon: 'Briefcase' },
  { path: '/organization/departments', label: '部门管理', group: '组织与人员', groupIcon: 'OfficeBuilding', icon: 'OfficeBuilding' },
  { path: '/organization/people', label: '人员与任职', group: '组织与人员', groupIcon: 'OfficeBuilding', icon: 'User' },
  { path: '/organization/brand-people', label: '品牌人员', group: '组织与人员', groupIcon: 'OfficeBuilding', icon: 'User' },
  { path: '/access/accounts', label: '账号与身份', group: '账号与权限', groupIcon: 'Key', icon: 'Key' },
  { path: '/access/roles', label: '角色与授权', group: '账号与权限', groupIcon: 'Key', icon: 'Key' },
  { path: '/access/menus', label: '菜单权限目录', group: '账号与权限', groupIcon: 'Key', icon: 'Menu' },
  { path: '/master-data/customers', label: '客户与联系人', group: '业务基础资料', groupIcon: 'FolderOpened', icon: 'User' },
  { path: '/master-data/owners', label: '业主单位', group: '业务基础资料', groupIcon: 'FolderOpened', icon: 'OfficeBuilding' },
  { path: '/master-data/accounting', label: '核算主体', group: '业务基础资料', groupIcon: 'FolderOpened', icon: 'OfficeBuilding' },
  { path: '/master-data/banks', label: '银行账户', group: '业务基础资料', groupIcon: 'FolderOpened', icon: 'Wallet' },
  { path: '/dictionaries/business', label: '业务字典', group: '字典管理', groupIcon: 'Setting', icon: 'Setting' },
  { path: '/dictionaries/finance', label: '财务字典', group: '字典管理', groupIcon: 'Setting', icon: 'Setting' },
  { path: '/audit/identity', label: '账号身份审计', group: '审计日志', groupIcon: 'Notebook', icon: 'User' },
  { path: '/audit/accounting', label: '核算账户审计', group: '审计日志', groupIcon: 'Notebook', icon: 'Wallet' },
  { path: '/audit/business', label: '业务字典审计', group: '审计日志', groupIcon: 'Notebook', icon: 'Collection' },
  { path: '/audit/finance', label: '财务字典审计', group: '审计日志', groupIcon: 'Notebook', icon: 'Tickets' },
]
export const adminMenus = adminWorkspaces
export const roleCatalog = [
  { code: 'SYSTEM_ADMIN', name: '超级管理员', scope: '全局', description: '管理系统配置、人员和账号，可跨部门办理业务。' },
  { code: 'BID_STAFF', name: '部门职员', scope: '办理部门', description: '办理任职部门的日常业务。' },
  { code: 'BID_SUPERVISOR', name: '部门主管', scope: '办理部门', description: '在当前单条有效授权范围内办理业务审核，不能自动成为财务确认人。' },
  { code: 'FINANCE', name: '财务', scope: '授权部门', description: '办理资金确认；不能同时审核和确认同一单据。' },
]
const legacyRoleNames: Record<string, string> = { BRAND_OPERATOR: '旧品牌操作员（待转换）', BRAND_SUPERVISOR: '旧品牌主管（待转换）', BRAND_FINANCE: '旧品牌财务（待转换）' }
export const roleName = (code: string) => roleCatalog.find(role => role.code === code)?.name || legacyRoleNames[code] || '其他业务角色'
export const statusName = (status: string | null) => status === 'ACTIVE' ? '有效' : status === 'INACTIVE' ? '停用' : status === null ? '未绑定' : '状态待确认'
export const scopeName = (scope: string) => ({ ALL: '全局', DEPARTMENT: '本部门', SELF: '本人', ASSIGNED: '指定范围' }[scope] || '按服务端授权范围')
export const eventName = (event: string) => ({ ACCOUNT_CREATED: '创建账号', ACCOUNT_CREDENTIALS_UPDATED: '修改账号登录信息', ROLE_GRANTED: '授予角色', BRAND_PERSON_CREATED: '创建品牌人员', INTERNAL_PERSON_CREATED: '创建内部人员', GRANTED: '授予品牌身份', REVOKED: '撤销品牌身份' }[event] || '身份配置变更')
export function configurationLink(workspace: string) { return '#/' + ({accounts:'access/accounts', accounting:'master-data/accounting', customers:'master-data/customers', owners:'master-data/owners', finance:'dictionaries/finance', dictionary:'dictionaries/business'}[workspace] || 'organization/departments') }
