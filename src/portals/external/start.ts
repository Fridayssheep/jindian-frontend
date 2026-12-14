import {
  ExternalEntrustmentError, formatExternalTime, getEntrustmentContext, readEntrustmentInvite,
  submitExternalEntrustment, type ExternalEntrustmentInput,
} from '../../services/externalEntrustment'

const invite = readEntrustmentInvite(window.location)
const preview = invite === 'preview'
const lifetime = new AbortController()
const { signal } = lifetime
const loading = document.getElementById('loading')!
const unavailable = document.getElementById('unavailable')!
const form = document.getElementById('intake-form')!
const receipt = document.getElementById('receipt')!
const retry = document.getElementById('retry')!
let unmount: (() => void) | undefined

function show(view: HTMLElement) {
  if (view !== form) {
    unmount?.()
    unmount = undefined
  }
  for (const section of [loading, unavailable, form, receipt]) section.hidden = section !== view
  view.querySelector('h2')?.focus()
}

function showUnavailable(reason?: string) {
  document.getElementById('unavailable-heading')!.textContent = reason ? '暂时无法打开表单' : '委托链接不可用'
  document.getElementById('unavailable-message')!.textContent = reason ?? '请联系发给您链接的工作人员，确认链接有效或获取新链接。'
  retry.hidden = !reason
  show(unavailable)
}

function isInvalidInvite(error: unknown) {
  return error instanceof ExternalEntrustmentError && [401, 403, 404, 410].includes(error.status)
}

async function submit(input: ExternalEntrustmentInput): Promise<string> {
  if (!invite || signal.aborted || form.hidden) return ''
  try {
    const result = preview
      ? { receiptId: 'DEMO-ENTRUSTMENT-001', submittedAt: new Date().toISOString() }
      : await submitExternalEntrustment(invite, input, signal)
    if (signal.aborted) return ''
    if (preview) {
      document.getElementById('receipt-heading')!.textContent = '演示填写完成'
      document.getElementById('receipt-message')!.textContent = '这是演示回执，填写内容未提交给投标部门。'
    }
    document.getElementById('receipt-id')!.textContent = result.receiptId
    document.getElementById('submitted-at')!.textContent = formatExternalTime(result.submittedAt)
    show(receipt)
  } catch (error) {
    if (signal.aborted) return ''
    if (isInvalidInvite(error)) showUnavailable()
    else if (error instanceof ExternalEntrustmentError && error.status > 0 && error.status < 500) return error.message
    else return '暂时无法确认提交结果，请先联系工作人员核实是否收到，再决定是否重新提交。'
  }
  return ''
}

async function load() {
  if (!invite) return showUnavailable()
  show(loading)
  try {
    const context = preview
      ? { departmentName: '投标部门（演示）', expiresAt: new Date(Date.now() + 86400000).toISOString() }
      : await getEntrustmentContext(invite, signal)
    if (signal.aborted) return
    const { mountForm } = await import('./mountForm')
    if (signal.aborted) return
    unmount = mountForm(form, context, submit)
    show(form)
  } catch (error) {
    if (signal.aborted) return
    if (isInvalidInvite(error)) showUnavailable()
    else showUnavailable(error instanceof ExternalEntrustmentError ? error.message : '服务暂不可用，请稍后重试。')
  }
}

window.addEventListener('pagehide', event => {
  if (event.persisted) return
  lifetime.abort()
  unmount?.()
})
retry.addEventListener('click', load)
void load()
