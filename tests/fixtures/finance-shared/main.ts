// Test-only trusted-source harness. All business HTTP is mocked by Playwright.
// Production Pinia, Vue Query, session boundary and all three finance composables run unchanged.
import { createApp, defineComponent, h, ref } from 'vue'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from 'vue-query'
import { usePortalSessionBoundary } from '../../../src/shared/composable/auth/usePortalSessionBoundary'
import { usePaymentRequest } from '../../../src/shared/composable/finance/usePaymentRequest'
import { useIncomeRegistration } from '../../../src/shared/composable/finance/useIncomeRegistration'
import { useSettlement } from '../../../src/shared/composable/finance/useSettlement'
import { requestInternal, type InternalIdentity } from '../../../src/shared/services/internalSession'
import type { LoginAccountingContext } from '../../../src/shared/stores/login'
import { brandScopeFixture } from './brand-scope'

type Row = { id: string; version: number; allowedActions: string[]; label: string }
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false }, mutations: { retry: false } } })

const FixturePage = defineComponent({
  setup() {
    const identity = ref<InternalIdentity | null>(null)
    const context = ref<LoginAccountingContext | null>(null)
    const enabled = ref(true)
    const recordId = ref('record-1')
    const taskId = ref('task-1')
    const result = ref('')
    let releaseRefresh: (() => void) | undefined
    let refreshOperation = async () => { identity.value = null; context.value = null }
    const login = usePortalSessionBoundary({ portal: 'fixture', identity, accountingContext: context }, () => refreshOperation())
    function registrationAdapter(kind: string) {
      const commands = {
        save: (id: string, version: number) => requestInternal<Row>(`fixture/${kind}/${id}`, { method: 'PATCH', body: JSON.stringify({ version }) }),
      }
      return {
        cacheKey: 'fixture', list: () => requestInternal<Row[]>(`fixture/${kind}`),
        get: (id: string) => requestInternal<Row>(`fixture/${kind}/${id}`), commands,
        actionFor: (_name: keyof typeof commands, args: unknown[]) => ({ id: String(args[0]), action: 'EDIT', version: Number(args[1]) }),
      }
    }
    const payment = usePaymentRequest({ adapter: registrationAdapter('payment'), recordId, enabled })
    const income = useIncomeRegistration({ adapter: registrationAdapter('income'), recordId, enabled })
    const commands = { generate: (id: string, input: { version: number }) => requestInternal<Row>(`fixture/settlement/${id}/generate`, { method: 'POST', body: JSON.stringify(input) }) }
    const settlement = useSettlement({
      adapter: {
        cacheKey: 'fixture', basis: (id: string) => requestInternal<{ label: string }>(`fixture/settlement/${id}/basis`),
        current: (id: string) => requestInternal<Row>(`fixture/settlement/${id}/current`),
        history: (id: string) => requestInternal<Row[]>(`fixture/settlement/${id}/history`), commands,
        actionFor: (_name: keyof typeof commands, args: unknown[]) => ({ id: String(args[0]), action: 'GENERATE', version: (args[1] as { version: number }).version }),
      }, taskId, enabled,
    })
    function start(kind: 'payment' | 'income' | 'settlement', version = 0) {
      result.value = '处理中'
      const pending = kind === 'settlement' ? settlement.commands.generate(`${taskId.value}-snapshot`, { version })
        : (kind === 'payment' ? payment : income).commands.save(recordId.value, version)
      void pending.then(() => { result.value = '命令成功' }, error => { result.value = error instanceof Error ? error.message : String(error) })
    }
    ;(window as unknown as { financeFixture: unknown }).financeFixture = {
      setIdentity(value: InternalIdentity | null) { identity.value = value },
      setContext(value: LoginAccountingContext | null) { context.value = value },
      setTask(value: string) { taskId.value = value },
      holdRefresh() { refreshOperation = () => new Promise<void>(resolve => { releaseRefresh = resolve }) },
      releaseRefresh() { releaseRefresh?.() },
      start,
      refetch() { return Promise.all([payment.recordsQuery.refetch(), income.recordsQuery.refetch()]) },
      snapshot() {
        return { identity: login.identity, subject: login.currentSubject, authorizationKey: login.authorizationKey,
          queryKeys: client.getQueryCache().getAll().map(query => query.queryKey),
          queryData: client.getQueryCache().getAll().map(query => query.state.data),
          payment: payment.recordsQuery.data.value, income: income.recordsQuery.data.value,
          settlement: settlement.currentQuery.data.value, result: result.value }
      },
    }
    return () => h('main', [
      h('h1', '共享财务编排独立验收（模拟接口）'),
      h('output', { 'data-testid': 'scope' }, login.authorizationKey),
      h('output', { 'data-testid': 'payment' }, JSON.stringify(payment.recordsQuery.data.value || [])),
      h('output', { 'data-testid': 'payment-detail' }, JSON.stringify(payment.recordQuery.data.value || null)),
      h('output', { 'data-testid': 'income' }, JSON.stringify(income.recordsQuery.data.value || [])),
      h('output', { 'data-testid': 'settlement' }, JSON.stringify(settlement.currentQuery.data.value || null)),
      h('output', { 'data-testid': 'result' }, result.value),
      h('output', { 'data-testid': 'error' }, payment.recordsQuery.error.value?.message || income.recordsQuery.error.value?.message || ''),
    ])
  },
})
createApp(new URLSearchParams(location.search).get('scenario') === 'brand-scope' ? brandScopeFixture(client) : FixturePage)
  .use(createPinia()).use(VueQueryPlugin, { queryClient: client }).mount('#app')
