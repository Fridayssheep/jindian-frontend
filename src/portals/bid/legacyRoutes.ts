import { bidUserManualMenu, portalKey, menus } from './config'
import type { RouteLocation } from 'vue-router'
const pending = () => import('./pages/ScopePage/ScopePage.vue')
const financeCreateRoute = (to: RouteLocation, path: string) => {
  if (to.query.new !== '1') return
  const query = { ...to.query }
  delete query.new
  return { path, query }
}
export const legacyRoutes = [
  // 本期搁置工作台和通知；旧地址只跳转，不加载页面或发起查询。
  { path: 'dashboard/:pathMatch(.*)*', redirect: '/entrustments/data' },
  { path: 'messages/:pathMatch(.*)*', redirect: '/entrustments/data' },
  ...menus.filter(x => !x.path.startsWith('/finance/payment-requests') && !x.path.startsWith('/finance/income-registrations') && !x.path.startsWith('/finance/invoice') && !['/dashboard', '/entrustments', '/projects', '/filing-tasks', '/messages', '/tasks', '/task-management', '/tenders', '/finance', '/finance/settlements', '/business-config', '/business-config/templates', '/account-sets', '/documents'].includes(x.path)).map(x => ({ path: x.path.slice(1), name: x.path.slice(1).replaceAll('/', '-'), component: pending, meta: { title: x.label } })),
  ...(portalKey === 'bid' ? [
    { path: bidUserManualMenu.path.slice(1), name: 'user-manual', component: () => import('./pages/UserManualPage/UserManualPage.vue'), meta: { title: bidUserManualMenu.label } },
    { path: 'finance/ledger', name: 'system-ledger', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '系统台账' } },
    { path: 'finance/ledger/obligations', name: 'finance-ledger-obligations', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '主体账户往来' } },
    { path: 'finance', name: 'finance-events', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '财务事件' } },
    { path: 'finance/payment-requests', name: 'finance-payment', component: () => import('./pages/FinancePage/FinancePage.vue'), beforeEnter: (to: RouteLocation) => financeCreateRoute(to, '/finance/payment-requests/new'), meta: { title: '请款登记' } },
    { path: 'finance/payment-requests/new', name: 'finance-payment-create', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '新增请款', backTo: '/finance/payment-requests' } },
    { path: 'finance/payment-requests/data', name: 'finance-payment-data', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '请款数据管理' } },
    { path: 'finance/payment-requests/review', name: 'finance-payment-review', redirect: (to: RouteLocation) => ({ path: '/finance/payment-requests', query: { ...to.query } }) },
    { path: 'finance/payment-requests/review/:id', name: 'finance-payment-review-detail', redirect: (to: RouteLocation) => ({ path: '/finance/payment-requests', query: { record: String(to.params.id), action: 'approve' } }) },
    { path: 'finance/payment-requests/invoice-review', name: 'finance-payment-invoice-review', redirect: (to: RouteLocation) => ({ path: '/finance/payment-requests', query: { ...to.query } }) },
    { path: 'finance/payment-requests/invoice-review/:id', name: 'finance-payment-invoice-review-detail', redirect: (to: RouteLocation) => ({ path: '/finance/payment-requests', query: { record: String(to.params.id), action: 'invoice-review' } }) },
    { path: 'finance/payment-requests/payment-confirmation', name: 'finance-payment-confirmation', redirect: (to: RouteLocation) => ({ path: '/finance/payment-requests', query: { ...to.query } }) },
    { path: 'finance/payment-requests/payment-confirmation/:id', name: 'finance-payment-confirmation-detail', redirect: (to: RouteLocation) => ({ path: '/finance/payment-requests', query: { record: String(to.params.id), action: 'payment-confirm' } }) },
    { path: 'finance/payment-requests/finance-review/:id', name: 'finance-payment-finance-review-detail', redirect: (to: RouteLocation) => to.params.id === 'disposition' ? '/finance/payment-requests' : `/finance/payment-requests/${encodeURIComponent(String(to.params.id))}` },
    { path: 'finance/payment-requests/finance-review', name: 'finance-payment-finance-review', redirect: '/finance/payment-requests' },
    // 本期隐藏开票申请及财务审核；旧地址不加载开票页面。
    { path: 'finance/invoice-application/:pathMatch(.*)*', redirect: '/finance/income-registrations' },
    // 开票能力暂未实现；旧审核地址统一回到收款登记，避免展示空的开票页面。
    { path: 'finance/invoice-department-review/:id', redirect: '/finance/income-registrations' },
    { path: 'finance/invoice-department-review', redirect: '/finance/income-registrations' },
    { path: 'finance/invoice-review/:pathMatch(.*)*', redirect: '/finance/income-registrations' },
    { path: 'finance/income-registrations', name: 'finance-income', component: () => import('./pages/FinancePage/FinancePage.vue'), beforeEnter: (to: RouteLocation) => financeCreateRoute(to, '/finance/income-registrations/new'), meta: { title: '收款登记' } },
    { path: 'finance/income-registrations/new', name: 'finance-income-create', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '新增收款', backTo: '/finance/income-registrations' } },
    { path: 'finance/income-registrations/data', name: 'finance-income-data', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '收款登记' } },
    { path: 'finance/income-registrations/all', name: 'finance-income-all-redirect', redirect: (to: RouteLocation) => ({ path: '/finance/income-registrations', query: { ...to.query } }) },
    { path: 'finance/income-registrations/all/:id', name: 'finance-income-all-detail-redirect', redirect: (to: RouteLocation) => ({ path: '/finance/income-registrations', query: { ...to.query, record: String(to.params.id), action: 'view' } }) },
    { path: 'finance/income-registrations/review', name: 'finance-income-review', redirect: (to: RouteLocation) => ({ path: '/finance/income-registrations', query: { ...to.query } }) },
    { path: 'finance/income-registrations/review/:id', name: 'finance-income-review-detail', redirect: (to: RouteLocation) => to.params.id === 'disposition' ? '/finance/income-registrations' : ({ path: '/finance/income-registrations', query: { record: String(to.params.id), action: 'approve' } }) },
    { path: 'finance/income-registrations/confirmation/:id', name: 'finance-income-confirmation-detail', redirect: (to: RouteLocation) => to.params.id === 'disposition' ? '/finance/income-registrations' : ({ path: '/finance/income-registrations', query: { record: String(to.params.id), action: 'income-confirm' } }) },
    { path: 'finance/income-registrations/confirmation', name: 'finance-income-confirmation', redirect: '/finance/income-registrations' },
    { path: 'finance/settlements', name: 'finance-settlements-redirect', redirect: (to: RouteLocation) => typeof to.query.taskId === 'string' && to.query.taskId
      ? typeof to.query.caseId === 'string' && to.query.caseId
        ? { path: `/tenders/${encodeURIComponent(to.query.caseId)}`, query: { taskId: to.query.taskId, taskTab: 'complete' } }
        : { path: `/tasks/${encodeURIComponent(to.query.taskId)}`, query: { taskTab: 'complete' } }
      : '/tenders' },
    { path: 'projects', name: 'projects', component: () => import('./pages/ProjectListPage/ProjectListPage.vue'), meta: { title: '公共项目' } },
    { path: 'projects/new', name: 'project-create', component: () => import('./pages/ProjectCreatePage/ProjectCreatePage.vue'), meta: { title: '新建公共项目', backTo: '/projects' } },
    { path: 'projects/:id', name: 'project-detail', component: () => import('./pages/ProjectListPage/ProjectListPage.vue'), meta: { title: '公共项目', backTo: '/projects' } },
    { path: 'entrustments', name: 'entrustments', redirect: '/entrustments/data' },
    { path: 'entrustments/data', name: 'entrustment-data', component: () => import('./pages/EntrustmentPage/EntrustmentPage.vue'), meta: { title: '投标委托数据管理' } },
    { path: 'entrustments/new', name: 'entrustment-create', component: () => import('./pages/EntrustmentPage/EntrustmentPage.vue'), meta: { title: '填写投标委托', backTo: '/entrustments/data' } },
    { path: 'entrustments/:id/edit', name: 'entrustment-edit', component: () => import('./pages/EntrustmentPage/EntrustmentPage.vue'), meta: { title: '补充委托资料', backTo: '/entrustments/data' } },
    { path: 'entrustments/:id', name: 'entrustment-detail', component: () => import('./pages/EntrustmentPage/EntrustmentPage.vue'), meta: { title: '委托详情', backTo: '/entrustments/data' } },
    { path: 'tenders/new', name: 'tender-create', component: () => import('./pages/InternalTenderCaseCreatePage/InternalTenderCaseCreatePage.vue'), meta: { title: '新建投标任务', backTo: '/tenders' } },
    // 合同跟进入口暂时隐藏；保留投标任务中的中标信息及移交办理。
    { path: 'contracts', name: 'contracts', redirect: '/tenders' },
    { path: 'contracts/:pathMatch(.*)*', name: 'contract-detail', redirect: '/tenders' },
    { path: 'tenders', name: 'tender-cases', component: () => import('./pages/InternalTenderCaseListPage/InternalTenderCaseListPage.vue'), meta: { title: '投标任务' } },
    { path: 'tenders/:id', name: 'tender-case-detail', component: () => import('./pages/InternalTenderCaseDetailPage/InternalTenderCaseDetailPage.vue'), meta: { title: '投标任务详情', backTo: '/tenders' } },
    { path: 'tasks', name: 'tender-tasks', component: () => import('./pages/InternalTenderTaskListPage/InternalTenderTaskListPage.vue'), meta: { title: '我的任务' } },
    { path: 'task-management', name: 'tender-task-management-redirect', redirect: (to: RouteLocation) => typeof to.query.caseId === 'string' ? `/tenders/${encodeURIComponent(to.query.caseId)}` : '/tenders' },
    // 旧二级任务链接只负责定位所属一级任务并打开右侧抽屉，不再渲染独立详情页。
    { path: 'tasks/:id', name: 'tender-task-detail-redirect', component: () => import('./pages/TaskRouteRedirectPage/TaskRouteRedirectPage.vue'), meta: { title: '打开所属投标任务', backTo: '/tasks' } },
    { path: 'filing-tasks/:id?', name: 'filing-tasks', component: () => import('./pages/ProjectFilingTasksPage/ProjectFilingTasksPage.vue'), meta: { title: '项目建档待办', backTo: '/filing-tasks' } },
    { path: 'projects/filing-tasks/:id', redirect: (to: RouteLocation) => `/filing-tasks/${encodeURIComponent(String(to.params.id))}` },
    { path: 'projects/filing-tasks', redirect: '/filing-tasks' },
    { path: 'finance/payment-requests/:id', name: 'payment-request-detail', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '请款登记详情', backTo: '/finance/payment-requests' } },
    // 兼容旧往来详情链接；系统台账保留列表作为底页，并以共享详情抽屉呈现责任详情。
    { path: 'finance/obligations/:obligationId', name: 'finance-obligation-detail', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '往来详情', backTo: '/finance/ledger/obligations' } },
    { path: 'finance/income-registrations/:id', name: 'income-registration-detail', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '收款登记详情', backTo: '/finance/income-registrations' } },
    { path: 'finance/:engagementId', name: 'tender-finance-detail', component: pending, meta: { title: '任务财务详情', backTo: '/finance' } },
    { path: 'people', name: 'people', component: () => import('./pages/PeoplePage/PeoplePage.vue'), meta: { title: '人员库' } },
    { path: 'people/:id', name: 'person-detail', component: () => import('./pages/PeoplePage/PeoplePage.vue'), meta: { title: '人员详情', backTo: '/people' } },
    // 工分管理和任务模板维护入口暂时隐藏；保留模板服务供投标任务创建读取已发布模板。
    { path: 'work-points/staff/:userId', name: 'work-points-staff-redirect', redirect: '/people' },
    { path: 'work-points', name: 'work-points-redirect', redirect: '/people' },
    { path: 'business-config', redirect: '/tenders' },
    { path: 'business-config/templates', name: 'tender-task-templates-redirect', redirect: '/tenders' },
    { path: 'business-config/templates/:id', name: 'tender-task-template-detail-redirect', redirect: '/tenders' },
    { path: 'account-sets', name: 'account-sets', component: () => import('./pages/AccountSetManagementPage/AccountSetManagementPage.vue'), meta: { title: '账套管理' } },
    { path: 'documents', name: 'document-center', component: () => import('./pages/DocumentCenterPage/DocumentCenterPage.vue'), meta: { title: '文件柜' } },
  ] : portalKey === 'admin' ? [{ path: 'system', redirect: '/system/people' }, { path: 'system/people/:id', component: pending, meta: { title: '人员详情' } }, { path: 'system/workbench', redirect: '/system/people' }, { path: 'system/organization-portals/:id', component: pending, meta: { title: '组织门户详情' } }] : []),
  { path: ':pathMatch(.*)*', component: pending, meta: { title: '页面' } },
]
