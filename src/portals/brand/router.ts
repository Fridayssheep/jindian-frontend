import { createRouter, createWebHashHistory } from 'vue-router'
const routes = [
  { path: '/people', name: 'brand-people', component: () => import('./pages/PeoplePage/PeoplePage.vue'), meta: { title: '人员管理' } },
  { path: '/account-sets', name: 'brand-account-sets', component: () => import('./pages/AccountSetManagementPage/AccountSetManagementPage.vue'), meta: { title: '账套管理' } },
  { path: '/documents', name: 'brand-document-center', component: () => import('./pages/DocumentCenterPage/DocumentCenterPage.vue'), meta: { title: '文件柜' } },
  { path: '/tasks/primary/:id', name: 'brand-document-primary-task', component: () => import('./pages/DocumentLinkedTaskPage/DocumentLinkedTaskPage.vue'), props: { level: 'primary' }, meta: { title: '一级任务详情', backTo: '/' } },
  { path: '/tasks/work/:id', name: 'brand-document-work-task', component: () => import('./pages/DocumentLinkedTaskPage/DocumentLinkedTaskPage.vue'), props: { level: 'work' }, meta: { title: '二级任务详情', backTo: '/' } },
  { path: '/finance', redirect: '/finance/payment-requests' },
  { path: '/finance/income-registrations', name: 'brand-finance-income', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '收款记录' } },
  { path: '/finance/income-registrations/records', name: 'brand-finance-income-records', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '收款记录' } },
  { path: '/finance/income-registrations/new', name: 'brand-finance-income-new', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '新增收款', backTo: '/finance/income-registrations' } },
  { path: '/finance/income-registrations/:id/edit', name: 'brand-finance-income-edit', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '编辑收款登记', backTo: '/finance/income-registrations/records' } },
  { path: '/finance/income-registrations/:id', name: 'brand-finance-income-detail', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '收款详情', backTo: '/finance/income-registrations/records' } },
  { path: '/finance/payment-requests', name: 'brand-finance-payment', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '请款记录' } },
  { path: '/finance/payment-requests/records', name: 'brand-finance-payment-records', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '请款记录' } },
  { path: '/finance/payment-requests/new', name: 'brand-finance-payment-new', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '新增请款', backTo: '/finance/payment-requests' } },
  { path: '/finance/payment-requests/:id/edit', name: 'brand-finance-payment-edit', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '编辑请款登记', backTo: '/finance/payment-requests/records' } },
  { path: '/finance/payment-requests/:id', name: 'brand-finance-payment-detail', component: () => import('./pages/FinancePage/FinancePage.vue'), meta: { title: '请款详情', backTo: '/finance/payment-requests/records' } },
  { path: '/finance/ledger', name: 'brand-finance-ledger', component: () => import('./pages/SystemLedgerPage/SystemLedgerPage.vue'), meta: { title: '系统台账' } },
  { path: '/finance/obligations/:obligationId', name: 'brand-finance-obligation-detail', component: () => import('./pages/SystemLedgerPage/SystemLedgerPage.vue'), meta: { title: '往来责任详情', backTo: '/finance/ledger/obligations', activeMenu: '/finance/ledger/obligations' } },
  { path: '/finance/ledger/obligations', name: 'brand-finance-obligations', component: () => import('./pages/SystemLedgerPage/SystemLedgerPage.vue'), meta: { title: '主体账户往来' } },

  { path: '/', redirect: '/finance/payment-requests' },
  { path: '/:pathMatch(.*)*', redirect: '/finance/payment-requests' },
]
export const router = createRouter({ history: createWebHashHistory(), routes, scrollBehavior: () => ({ top: 0 }) })
router.beforeEach(to => {
  if (to.path === '/finance/ledger' && to.query.view === 'obligations') {
    const { view: _view, ...query } = to.query
    return { path: '/finance/ledger/obligations', query, replace: true }
  }
})
