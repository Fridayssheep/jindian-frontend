import { searchProjects } from '../../services/public/partnerAuth'
import { bindSearch, type Filters } from './search'
import { projectRow } from './table'

export function bindPartnerCatalog(root: HTMLElement) {
  const error = root.querySelector<HTMLElement>('.partner-catalog-error')!
  const loading = root.querySelector<HTMLElement>('.partner-catalog-status')!
  const empty = root.querySelector<HTMLElement>('.partner-catalog-empty')!
  const table = root.querySelector<HTMLElement>('.table-wrap.partner')!
  const rows = table.querySelector('tbody')!
  let pending: AbortController | undefined
  const search = bindSearch(root, {
    onChange: query,
    onInvalid: message => show(error, `${message}。`),
    resetDraftOnLastChip: true,
  })

  function show(view: HTMLElement, message?: string) {
    if (message !== undefined) view.textContent = message
    for (const element of [error, loading, empty, table]) element.hidden = element !== view
    search.setBusy(view === loading)
  }

  async function query(filters: Filters | null) {
    // Clearing an applied filter or resetting must also discard any late result.
    pending?.abort()
    rows.replaceChildren()
    if (!filters) return show(empty, '请输入项目名称或所在地开始查询。')
    pending = new AbortController()
    const { signal } = pending
    show(loading)
    try {
      const { data } = await searchProjects(filters.name, filters.location, signal)
      if (signal.aborted) return
      if (!Array.isArray(data?.items)) return show(error, '项目查询响应无法读取，请重试。')
      if (!data.items.length) return show(empty, '没有找到当前合作方可见的已发布项目。')
      const results = data.items.map(item => projectRow(item.name, item.projectCode, item.location, item.type, item.publishedUpdatedAt))
      rows.replaceChildren(...results)
      show(table)
    } catch (cause) {
      if (signal.aborted) return
      show(error, cause instanceof Error && !(cause instanceof TypeError || cause instanceof SyntaxError)
        ? cause.message : '项目查询服务暂时不可用，请稍后重试。')
    }
  }
}
