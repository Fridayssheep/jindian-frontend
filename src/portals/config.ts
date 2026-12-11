export type PortalKey = 'bid' | 'admin' | 'brand' | 'operations' | 'public'

export interface PortalMenuItem {
  path: string
  label: string
  group?: string
  icon?: string
  groupIcon?: string
}

export interface PortalConfig {
  key: PortalKey
  title: string
  subtitle: string
  primary: string
  menus: PortalMenuItem[]
  homePath: string
}

export const portals: Record<PortalKey, PortalConfig> = {
  bid: {
    key: 'bid', title: '投标门户', subtitle: '企业业务协同平台', primary: '#2868b2', homePath: '/bid/',
    menus: [
      { path: '/entrustments/data', label: '投标委托', icon: 'briefcase' },
      { path: '/projects', label: '项目管理', icon: 'folder' },
      { path: '/finance/payment-requests', label: '请款记录', group: '财务协同', icon: 'receipt', groupIcon: 'wallet' },
      { path: '/finance/income-registrations', label: '收款记录', group: '财务协同', icon: 'banknote', groupIcon: 'wallet' },
      { path: '/people', label: '人员管理', icon: 'users' },
    ],
  },
  admin: {
    key: 'admin', title: '管理控制台', subtitle: '企业业务协同平台', primary: '#7654a4', homePath: '/admin/',
    menus: [
      { path: '/organization/departments', label: '组织管理', icon: 'building' },
      { path: '/access/accounts', label: '账号管理', group: '访问控制', icon: 'user-cog', groupIcon: 'shield' },
      { path: '/access/roles', label: '角色权限', group: '访问控制', icon: 'key', groupIcon: 'shield' },
      { path: '/master-data/customers', label: '客户资料', group: '基础资料', icon: 'contact', groupIcon: 'database' },
      { path: '/dictionaries/business', label: '业务字典', group: '字典配置', icon: 'book', groupIcon: 'settings' },
      { path: '/documents', label: '文件柜', icon: 'archive' },
    ],
  },
  brand: {
    key: 'brand', title: '品牌门户', subtitle: '企业业务协同平台', primary: '#9b6417', homePath: '/brand/',
    menus: [
      { path: '/finance/payment-requests', label: '请款记录', group: '财务协同', icon: 'receipt', groupIcon: 'wallet' },
      { path: '/finance/income-registrations', label: '收款记录', group: '财务协同', icon: 'banknote', groupIcon: 'wallet' },
      { path: '/finance/ledger', label: '系统台账', group: '财务协同', icon: 'ledger', groupIcon: 'wallet' },
      { path: '/people', label: '人员管理', icon: 'users' },
      { path: '/documents', label: '文件柜', icon: 'archive' },
    ],
  },
  operations: {
    key: 'operations', title: '运营门户', subtitle: '企业业务协同平台', primary: '#147d73', homePath: '/operations/',
    menus: [
      { path: '/supervision', label: '监理任务', icon: 'clipboard' },
      { path: '/account-sets', label: '公共业务资料', icon: 'database' },
      { path: '/documents', label: '文件柜', icon: 'archive' },
    ],
  },
  public: {
    key: 'public', title: '合作方目录', subtitle: '项目公共信息服务', primary: '#405e79', homePath: '/public/',
    menus: [{ path: '/projects', label: '项目公共目录', icon: 'folder' }],
  },
}

export const portalKeys = Object.keys(portals) as PortalKey[]
export function portalHashHref(portal: PortalKey, path: string): string { return `${portals[portal].homePath}#${path}` }
