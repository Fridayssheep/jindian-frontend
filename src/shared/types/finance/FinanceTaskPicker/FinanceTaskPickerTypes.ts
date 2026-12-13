/** 任务选择模板只依赖展示字段；授权、业务状态与接口 DTO 留在门户内。 */
export interface FinanceTaskPickerCase {
  caseId: string
  caseCode: string
  caseName: string | null
  projectName: string | null
  status?: string
  responsibleDisplayName?: string | null
}

export interface FinanceTaskPickerTask {
  taskId: string
  taskCode: string
  taskName: string
  status?: string
  projectName: string | null
  responsibleDisplayName?: string | null
  taskDisplayName?: string
  /** 仅为展示和交互提示，最终资格由调用方重新读取并核验。 */
  selectionDisabledReason?: string
  originalRecordHref?: string
}

export interface FinanceTaskPickerPagination {
  page: number
  pageSize: number
  total: number
}
