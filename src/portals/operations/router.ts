import { createRouter, createWebHashHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/supervision' },
    { path: '/account-sets', component: () => import('./pages/AccountSetManagementPage/AccountSetManagementPage.vue'), meta: { title: '公共业务资料', backTo: '/supervision' } },
    { path: '/documents', component: () => import('./pages/DocumentCenterPage/DocumentCenterPage.vue'), meta: { title: '文件柜', backTo: '/supervision' } },
    { path: '/supervision', component: () => import('./pages/OperationsTaskListPage/OperationsTaskListPage.vue'), meta: { title: '监理任务' } },
    { path: '/supervision/:id', component: () => import('./pages/OperationsTaskDetailPage/OperationsTaskDetailPage.vue'), meta: { title: '监理任务详情', backTo: '/supervision' } },
    { path: '/:pathMatch(.*)*', redirect: '/supervision' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
