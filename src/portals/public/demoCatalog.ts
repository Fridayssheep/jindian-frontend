import { bindPublicationDialogs } from './publicationDialog'
import { draft, samplePublications, saveDraft, statusClass, transition, transitions, type DemoOperator, type Publication, type StatusAction } from './publications'
import { bindSearch, type Filters } from './search'
import { projectRow, textRow } from './table'

const labels: Record<StatusAction, [string, string]> = {
  submit: ['提交审批', 'primary'],
  approve: ['异人审批通过', 'primary'],
  return: ['退回修改', 'warning'],
  suspend: ['紧急暂停', 'warning'],
  withdraw: ['审批人撤回', 'danger'],
  resubmit: ['重新提交审批', ''],
}

function actionButton(label: string, tone: string, onClick: () => void) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = `action-button ${tone}`
  button.textContent = label
  button.addEventListener('click', onClick)
  return button
}

export function bindDemoCatalog(root: HTMLElement) {
  const items = samplePublications()
  const dialogs = bindPublicationDialogs(root)
  const operator = root.querySelector('select')!
  const governance = root.querySelector<HTMLElement>('#governance')!
  const preview = root.querySelector<HTMLElement>('#preview')!
  const previewHint = root.querySelector<HTMLElement>('.preview-hint')!
  const message = root.querySelector<HTMLElement>('.catalog-message')!
  const empty = root.querySelector<HTMLElement>('.catalog-empty')!
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role=tab]'))
  let activeOperator: DemoOperator = 'A'
  let applied: Filters | null = null
  let timer: number | undefined

  function notify(text: string, warning = false) {
    window.clearTimeout(timer)
    message.textContent = text
    message.classList.toggle('warning', warning)
    message.hidden = false
    timer = window.setTimeout(() => { message.hidden = true }, 3000)
  }

  function change(item: Publication, action: StatusAction) {
    dialogs.change(item, action, version => {
      const error = transition(item, version, action, activeOperator)
      if (error) return notify(error, true)
      render()
      notify(`本地示例状态已更新为“${item.status}”`)
    })
  }

  function governanceRow(item: Publication) {
    const row = textRow([item.name, item.maskedCode, item.location, item.type])
    const status = document.createElement('span')
    status.className = `status-pill ${statusClass[item.status]}`
    status.append(document.createElement('i'), item.status)
    row.insertCell().append(status)
    const actions = document.createElement('div')
    actions.className = 'table-row-actions'
    row.insertCell().append(actions)
    if (item.status === '草稿') {
      actions.append(actionButton('编辑草稿', '', () => dialogs.edit(item, (fields, version) => {
        if (!saveDraft(item, version, fields)) return notify('只有当前草稿可以编辑，请重新打开记录', true)
        render()
        notify('已保存本地示例草稿')
      })))
    }
    for (const action of transitions[item.status]) {
      const [label, tone] = labels[action]
      const button = actionButton(label, tone, () => change(item, action))
      button.disabled = action === 'approve' && item.submittedBy === activeOperator
      actions.append(button)
    }
    if (item.status === '已撤回') {
      actions.append(actionButton('创建新版本草稿', 'primary', () => {
        items.unshift(draft(item))
        render()
        notify('已复制为新的本地示例草稿，原撤回记录保持不变')
      }))
    }
    return row
  }

  function render() {
    const previewing = !preview.hidden
    const current = previewing ? preview : governance
    const table = current.querySelector<HTMLElement>('.table-wrap')!
    const filters = applied
    const matches = filters ? items.filter(item => (
      (!previewing || item.status === '已发布') && item.name.includes(filters.name) && item.location.includes(filters.location)
    )).slice(0, 20) : []
    const rows = matches.map(item => previewing
      ? projectRow(item.name, item.maskedCode, item.location, item.type, item.updatedAt)
      : governanceRow(item))
    table.querySelector('tbody')!.replaceChildren(...rows)
    table.hidden = !rows.length
    empty.hidden = Boolean(rows.length)
    empty.querySelector('p')!.textContent = previewing
      ? filters ? '没有匹配的已发布示例记录' : '请先输入名称或所在地条件，再预览已发布项目'
      : filters ? '没有匹配的示例记录' : '请输入项目名称或所在地开始查询'
  }

  function showTab(panel: HTMLElement) {
    for (const tab of tabs) {
      const current = tab.getAttribute('aria-controls') === panel.id
      tab.setAttribute('aria-selected', String(current))
      tab.tabIndex = current ? 0 : -1
    }
    governance.hidden = panel !== governance
    preview.hidden = previewHint.hidden = panel !== preview
    render()
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => showTab(tab.getAttribute('aria-controls') === 'preview' ? preview : governance))
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const next = event.key === 'Home' ? governance : event.key === 'End' ? preview : governance.hidden ? governance : preview
      showTab(next)
      tabs.find(tab => tab.tabIndex === 0)?.focus()
    })
  }
  const search = bindSearch(governance, {
    onChange(filters) {
      applied = filters
      message.hidden = true
      render()
    },
    onInvalid: warning => notify(warning, true),
  })
  operator.addEventListener('change', () => {
    activeOperator = operator.value === 'B' ? 'B' : 'A'
    render()
  })
  root.querySelector('[data-create]')!.addEventListener('click', () => dialogs.edit(null, fields => {
    items.unshift(draft(fields))
    if (governance.hidden) showTab(governance)
    search.selectName(fields.name)
    notify('已创建本地示例草稿；未创建真实发布记录')
  }))
}
