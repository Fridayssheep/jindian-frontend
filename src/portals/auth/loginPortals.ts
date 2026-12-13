/** 登录落点沿用各门户的入口约定，独立于工作区菜单排序和账号权限。 */
export const loginPortals = [
  {
    key: 'bid', port: 5180, name: '投标部门', description: '委托、投标任务与财务协同',
    title: '投标部门系统', action: '登录并进入投标门户', landing: '/entrustments/data',
  },
  {
    key: 'admin', port: 5181, name: '管理控制台', description: '人员、组织与系统管理',
    title: '管理控制台', action: '登录并进入管理控制台', landing: '/organization/departments',
  },
  {
    key: 'brand', port: 5182, name: '品牌公司', description: '品牌财务与监理协作',
    title: '品牌公司门户', action: '登录并进入品牌公司门户', landing: '/finance/payment-requests',
  },
  {
    key: 'operations', port: 5185, name: '运营中心', description: '监理任务与阶段结算',
    title: '运营中心门户', action: '登录并进入运营中心门户', landing: '/supervision',
  },
] as const

export type LoginPortal = (typeof loginPortals)[number]
