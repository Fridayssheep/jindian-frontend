import { brandRequest as requestInternal } from './identityaccess/brandRequest'

export interface BrandPrimaryTaskSummary {
  projectId: string
  projectName: string
  projectVersion: number
  projectPartyId: string
  primaryTaskId: string
  primaryTaskNumber: string
  primaryTaskName: string
  primaryTaskTypeCode: 'TENDER' | 'SUPERVISION'
  primaryTaskStatus: string
  primaryTaskVersion: number
  brandNameSnapshot: string
  operationsCenterNameSnapshot: string | null
  allowedActions: string[]
}
export interface BrandPrimaryTaskDetail {
  summary: BrandPrimaryTaskSummary
  nodes: Array<{ taskId: string; taskNumber: string; taskName: string; status: string; version: number }>
}
export interface BrandPrimaryTaskPage { items: BrandPrimaryTaskSummary[]; page: number; pageSize: number; total: number }

// 品牌范围由后端会话和当前项目参与方决定，客户端不发送品牌或部门身份。
export function listBrandPrimaryTasks(input: { keyword: string; page: number; pageSize: number; primaryTaskTypeCode?: 'TENDER' | 'SUPERVISION'; taskNameOrNumberOnly?: boolean }, signal?: AbortSignal): Promise<BrandPrimaryTaskPage> {
  const query = new URLSearchParams({ keyword: input.keyword, page: String(input.page), pageSize: String(input.pageSize) })
  if (input.taskNameOrNumberOnly) query.set('taskNameOrNumberOnly', 'true')
  if (input.primaryTaskTypeCode) query.set('primaryTaskTypeCode', input.primaryTaskTypeCode)
  return requestInternal(`task-assistance/primary-tasks?${query}`, { signal })
}
export function getBrandPrimaryTask(id: string, signal?: AbortSignal): Promise<BrandPrimaryTaskDetail> {
  const primaryTaskId = typeof id === 'string' ? id.trim() : ''
  if (!primaryTaskId || primaryTaskId === 'undefined' || primaryTaskId === 'null') {
    return Promise.reject(new Error('缺少一级任务标识，无法读取任务详情'))
  }
  return requestInternal(`task-assistance/primary-tasks/${encodeURIComponent(primaryTaskId)}`, { signal })
}
