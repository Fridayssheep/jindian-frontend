import { invalidateInternalProjectLibrary } from '../internalQueryCache'
import { api, writeApi } from '../http/client'
import type { InternalPageSlice } from '../http/pagination'
import type { InternalProjectFilingTask, InternalTenderReadParams } from '../task/tenderTaskTypes'

export async function listInternalProjectFilingTasks(params: InternalTenderReadParams): Promise<InternalPageSlice<InternalProjectFilingTask>> {
  const query = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) })
  if (params.status) query.set('status', params.status)
  return api<InternalPageSlice<InternalProjectFilingTask>>(`/tender/filing-tasks?${query}`)
}

export async function getInternalProjectFilingTask(id: string): Promise<InternalProjectFilingTask> {
  return api<InternalProjectFilingTask>(`/tender/filing-tasks/${encodeURIComponent(id)}`)
}

/** 工程类别由后端按委托最新提交快照带入，建档请求不重复传分类。 */
export async function completeInternalProjectFilingWithNewProject(id: string, version: number, input: { standardName: string; location: string; projectType: string }): Promise<InternalProjectFilingTask> {
  const result = await writeApi<InternalProjectFilingTask>(`/tender/filing-tasks/${encodeURIComponent(id)}/complete-new-project?version=${encodeURIComponent(String(version))}`, 'POST', input)
  await invalidateInternalProjectLibrary()
  return result
}

export async function completeInternalProjectFilingWithExistingProject(id: string, version: number, projectId: string): Promise<InternalProjectFilingTask> {
  return writeApi(`/tender/filing-tasks/${encodeURIComponent(id)}/complete-existing-project?version=${encodeURIComponent(String(version))}`, 'POST', { projectId })
}
