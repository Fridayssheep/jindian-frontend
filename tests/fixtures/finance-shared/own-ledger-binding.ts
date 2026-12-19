import { createApp, defineComponent, h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import OwnLedgerRegistrationForm from '../../../src/shared/pages/finance/OwnLedgerWorkspaceView/OwnLedgerRegistrationForm/OwnLedgerRegistrationForm.vue'
import OwnLedgerTaskForm from '../../../src/shared/pages/finance/OwnLedgerWorkspaceView/OwnLedgerTaskForm/OwnLedgerTaskForm.vue'
import type { FinanceKind } from '../../../src/shared/types/finance/FinanceModels'
import type { BrandTaskAssistance } from '../../../src/shared/types/finance/OwnLedgerAssistance'
import type { BrandFinanceRegistrationInput, OwnLedgerTaskBindingSlot } from '../../../src/shared/types/finance/OwnLedgerRegistrationTypes'
import { financeSubjectDictionaries } from '../../helpers/financeSubjectDictionaries'

const Fixture = defineComponent({ setup() {
  const kind: FinanceKind = new URLSearchParams(location.search).get('kind') === 'INCOME' ? 'INCOME' : 'PAYMENT'
  const taskId = ref(''), sourceIssue = ref(''), result = ref('')
  const draft = ref<BrandFinanceRegistrationInput>({ amount: 120, counterpartyName: '原往来客户', invoiceMode: 'INVOICE_FIRST',
    details: { applicationDate: '2026-11-08', counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'customer',
      accountReferenceId: 'own-account', businessRemark: '原业务说明', remark: '原到账说明',
      feeLines: [{ remark: '原费用内容', amount: '120.00' }], remitterName: '原汇款人', interestAmount: '3.00' },
    files: [new File(['proof'], '尚未上传的材料.pdf', { type: 'application/pdf' })] })
  const accounts = [{ accountReferenceId: 'own-account', accountName: '当前品牌账户', bankName: '测试银行', maskedAccountNumber: '622200001234', departmentId: null, status: 'ACTIVE', accountAttribute: 'BASIC' }]
  const task: BrandTaskAssistance = {
    sourceIdentity: { projectId: 'project', primaryTaskId: 'primary', primaryTaskTypeCode: 'TENDER', taskId: 'binding-task', taskTypeCode: kind === 'PAYMENT' ? 'BOND_PAYMENT' : 'BOND_REFUND', departmentId: 'bid', primaryTaskVersion: 2, taskVersion: 3 },
    taskNumber: 'TASK-01', taskName: '可关联节点', projectName: '任务项目', taskStatus: 'IN_PROGRESS', handlingStatus: 'PENDING',
    principalSubjectId: 'principal', agentSubjectId: 'brand-current',
    delegationParties: [{ subjectId: 'principal', name: '委托部门' }, { subjectId: 'brand-current', name: '当前品牌' }],
    definedPrincipal: 100, bondType: 'BID_BOND', entrustment: 'ENTRUSTED', route: null, blockedReason: null,
    allowedActions: [kind === 'PAYMENT' ? 'CREATE_PAYMENT' : 'CREATE_RECEIPT'], fundsResults: [],
  }
  function captured(value: BrandFinanceRegistrationInput) {
    result.value = JSON.stringify({ ...value, files: value.files.map(file => file.name) })
  }
  function binding(slot: Pick<OwnLedgerTaskBindingSlot, 'captureDraft' | 'disabled' | 'disabledReason'>) {
    return h('section', { 'data-testid': 'task-binding-slot' }, [
      h('h2', '关联项目任务（可选）'),
      h('button', { disabled: slot.disabled, onClick: () => { draft.value = slot.captureDraft(); taskId.value = taskId.value === 'binding-task' ? 'replacement-task' : 'binding-task' } }, '关联测试任务'),
      taskId.value ? h('button', { disabled: slot.disabled, onClick: () => {
        draft.value = slot.captureDraft(); delete draft.value.taskId; delete draft.value.typeCode
        draft.value.details.linkedTask = false; taskId.value = ''; sourceIssue.value = ''
      } }, '移除任务关联') : null,
      h('button', { onClick: () => captured(slot.captureDraft()) }, '读取当前草稿'),
      h('p', { 'data-testid': 'binding-disabled-reason' }, slot.disabledReason),
    ])
  }
  return () => h('main', [
    h('button', { onClick: () => { sourceIssue.value = '当前来源权限已失效，请更换或移除关联。' } }, '模拟来源失效'),
    taskId.value ? h(OwnLedgerTaskForm, {
      key: taskId.value, kind, task: { ...task, sourceIdentity: { ...task.sourceIdentity, taskId: taskId.value } }, sourceTaskId: taskId.value, sourceIssue: sourceIssue.value,
      initialDraft: draft.value, subjectId: 'brand-current', subjectName: '当前品牌', accounts, accountsLoading: false,
      accountError: '', loading: false, financeDictionaries: financeSubjectDictionaries, onSave: captured,
    }, { 'task-binding': binding }) : h(OwnLedgerRegistrationForm, {
      kind, mode: 'CREATE', initialDraft: draft.value, applicantName: '申请人', subjectId: 'brand-current', subjectName: '当前品牌',
      accounts, customers: [{ category: 'CUSTOMER', objectId: 'customer', name: '原往来客户' }], departments: [],
      delegationOptions: [{ category: 'DEPARTMENT', objectId: 'principal', subjectId: 'principal', name: '委托部门' }],
    }, { 'task-binding': binding }),
    h('output', { 'data-testid': 'captured-draft' }, result.value),
  ])
} })
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] })
createApp(Fixture).use(ElementPlus).use(router).mount('#app')
