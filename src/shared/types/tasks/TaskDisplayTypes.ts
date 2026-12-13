import type { TagProps } from 'element-plus'

/** TaskOverview 的既有 props；不包含门户状态或授权规则。 */
export interface TaskOverviewDisplay {
  code: string
  title: string
  statusLabel: string
  statusTone: TagProps['type']
  progress: number
  metrics: { label: string; value: number | string }[]
  progressLabel?: string
}

/** 门户负责状态语义和时间格式，共享组件只负责展示。 */
export interface TaskDisplayRow {
  id: string
  name: string
  code?: string
  description?: string
  executor?: string
  statusLabel: string
  statusTone: TagProps['type']
  timeRange?: string
  completedAt?: string
}
