import { createApp, defineComponent, h, reactive, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import IncomeRegistrationForm from '../../../src/shared/components/finance/IncomeRegistrationForm/IncomeRegistrationForm.vue'
import OwnLedgerTaskForm from '../../../src/shared/pages/finance/OwnLedgerWorkspaceView/OwnLedgerTaskForm/OwnLedgerTaskForm.vue'
import type { BrandTaskAssistance } from '../../../src/shared/types/finance/OwnLedgerAssistance'
import type { BrandFinanceRegistrationInput } from '../../../src/shared/types/finance/OwnLedgerRegistrationTypes'
import { financeSubjectDictionaries } from '../../helpers/financeSubjectDictionaries'
const Fixture = defineComponent({ setup() {
  const fields = reactive({ remitterName: '', amount: 0, interestAmount: 0, remark: '' })
  if (new URLSearchParams(location.search).get('mode') === 'task') {
    const task = ref<BrandTaskAssistance>({
      sourceIdentity: { projectId: 'project', primaryTaskId: 'primary', primaryTaskTypeCode: 'TENDER', taskId: 'task-original', taskTypeCode: 'BOND_PAYMENT', departmentId: 'bid', primaryTaskVersion: 2, taskVersion: 3 },
      taskNumber: 'TASK-01', taskName: '来源任务', projectName: '来源项目', taskStatus: 'IN_PROGRESS', handlingStatus: 'PENDING',
      principalSubjectId: 'principal', agentSubjectId: 'brand-current',
      delegationParties: [{ subjectId: 'principal', name: '原委托部门' }, { subjectId: 'brand-current', name: '当前品牌' }, { subjectId: 'other-company', name: '其他有效公司' }],
      definedPrincipal: 500, paymentAmount: 100, bondType: 'BID_BOND', entrustment: 'ENTRUSTED', route: null, blockedReason: null, allowedActions: ['CREATE_PAYMENT'], fundsResults: [],
    })
    const saved = ref('')
    return () => h('main', [
      h('button', { onClick: () => { task.value = { ...task.value, sourceIdentity: { ...task.value.sourceIdentity }, taskName: '重新读取的任务标题' } } }, '刷新同一任务资料'),
      h('button', { onClick: () => { task.value = { ...task.value, sourceIdentity: { ...task.value.sourceIdentity, taskId: 'task-other' }, paymentAmount: 200 } } }, '切换到另一任务'),
      h(OwnLedgerTaskForm, { task: task.value, subjectId: 'brand-current', subjectName: '当前品牌', accounts: [], accountsLoading: false, accountError: '', loading: false, financeDictionaries: financeSubjectDictionaries,
        onSave: (input: BrandFinanceRegistrationInput) => { saved.value = JSON.stringify(input) } }),
      h('output', { 'data-testid': 'saved-task-form' }, saved.value),
    ])
  }
  return () => h(IncomeRegistrationForm, { fields, showActions: false, onChange: patch => Object.assign(fields, patch) })
} })
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] })
createApp(Fixture).use(ElementPlus).use(router).mount('#app')
