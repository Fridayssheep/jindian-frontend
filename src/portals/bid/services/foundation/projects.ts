import type { Project } from '../../types'
import { invalidateInternalProjectLibrary } from '../internalQueryCache'
import { api, writeApi } from '../http/client'

export async function findInternalProjectCandidates(keyword: string, signal?: AbortSignal): Promise<Project[]> {
  const query = new URLSearchParams({ keyword: keyword.trim() })
  const rows = await api<Array<{ id: string; projectCode?: string; standardName: string; projectLocation: string; projectType: string; businessCategoryCode?: string | null; engineeringTypeCode?: string | null }>>(`/tender/projects/candidates?${query}`, { signal })
  return rows.map(row => ({ id: row.id, code: row.projectCode || row.id, name: row.standardName, location: row.projectLocation, type: row.projectType, businessCategoryCode: row.businessCategoryCode === undefined ? row.projectType ?? null : row.businessCategoryCode, engineeringTypeCode: row.engineeringTypeCode ?? null, status: 'ACTIVE', archived: false, active: true }))
}

export async function listInternalProjectLibrary(params: { keyword?: string; status?: string } = {}, signal?: AbortSignal): Promise<Project[]> {
  const query = new URLSearchParams()
  if (params.keyword?.trim()) query.set('keyword', params.keyword.trim())
  if (params.status?.trim()) query.set('status', params.status.trim())
  const suffix = query.toString() ? `?${query}` : ''
  const rows = await api<Array<{ id: string; projectCode?: string; standardName: string; projectLocation: string; projectType: string; businessCategoryCode?: string | null; engineeringTypeCode?: string | null; status: string; archived: boolean }>>(`/tender/projects${suffix}`, { signal })
  return rows.map(row => ({ id: row.id, code: row.projectCode || row.id, name: row.standardName, location: row.projectLocation, type: row.projectType, businessCategoryCode: row.businessCategoryCode === undefined ? row.projectType ?? null : row.businessCategoryCode, engineeringTypeCode: row.engineeringTypeCode ?? null, status: row.status, archived: row.archived, active: row.status === 'ACTIVE' && !row.archived }))
}

export async function findProjectsForFiling(keyword: string, signal?: AbortSignal): Promise<Project[]> {
  const term = keyword.trim()
  const library = listInternalProjectLibrary({ keyword: term, status: 'ACTIVE' }, signal)
  // 项目库支持编号和现名，非空名称候选还可命中曾用名。
  const [projects, names] = await Promise.all([library, term ? findInternalProjectCandidates(term, signal) : []])
  const eligible = new Map<string, Project>()
  for (const project of [...projects, ...names]) {
    if (project.active && !project.archived) eligible.set(project.id, project)
  }
  return [...eligible.values()]
}

export interface InternalFoundationProject {
  projectId: string
  projectCode: string
  standardName: string
  projectLocation: string
  projectType: string
  status: string
}

export async function createInternalFoundationProject(input: { standardName: string; projectLocation: string; projectType: string; engineeringTypeCode?: string | null }): Promise<InternalFoundationProject> {
  // 工程类别是选填项：未选择时不发送该字段，避免把空值当成一次显式分类变更。
  const { engineeringTypeCode, ...rest } = input
  const body = engineeringTypeCode ? { ...rest, engineeringTypeCode } : rest
  const result = await writeApi<InternalFoundationProject>('/foundation/projects', 'POST', body)
  await invalidateInternalProjectLibrary()
  return result
}
