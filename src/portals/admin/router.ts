import { createRouter, createWebHashHistory } from 'vue-router'
const workspace = () => import('./pages/ConfigurationWorkspacePage/ConfigurationWorkspacePage.vue')
const supervisionCreate = () => import('./pages/SupervisionTaskCreatePage/SupervisionTaskCreatePage.vue')
const documentCenter = () => import('./pages/DocumentCenterPage/DocumentCenterPage.vue')
const moved: Record<string, string> = { people: '/organization/people', accounts: '/access/accounts', 'role-grants': '/access/roles', menus: '/access/menus', audit: '/audit/identity', configuration: '/dictionaries/business' }
const configuration: Record<string, string> = { dictionary:'/dictionaries/business', finance:'/dictionaries/finance', accounts:'/access/accounts', accounting:'/master-data/accounting', customers:'/master-data/customers', owners:'/master-data/owners', projects:'/organization/departments' }
export const router = createRouter({ history: createWebHashHistory(), routes: [
  { path: '/supervision/create', component: supervisionCreate },
  { path: '/documents', component: documentCenter, meta: { title: '文件柜' } },
  { path: '/organization/:view(departments|people|brand-people)', component: workspace },
  { path: '/access/:view(accounts|roles|menus)', component: workspace },
  { path: '/master-data/:view(customers|owners|accounting|banks)', component: workspace },
  { path: '/dictionaries/:view(business|finance)', component: workspace },
  { path: '/audit/:view(identity|accounting|business|finance)', component: workspace },
  { path: '/system/configuration/:workspace', redirect: to => configuration[String(to.params.workspace)] || '/organization/departments' },
  { path: '/system/:section', redirect: to => moved[String(to.params.section)] || '/organization/departments' },
  { path: '/', redirect: '/organization/departments' }, { path: '/:pathMatch(.*)*', redirect: '/organization/departments' },
], scrollBehavior: () => ({ top: 0 }) })
