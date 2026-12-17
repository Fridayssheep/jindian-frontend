import { listInternalProjectLibrary } from './foundation/projects'
import type { LibraryProject, ProjectRow } from '../projectLibrary'

/** 项目库只展示后端已授权的真实候选项目，不再生成本地演示记录。 */
export async function getProjectLibrary(signal?: AbortSignal): Promise<LibraryProject[]> {
  const projects = await listInternalProjectLibrary({ status: 'ACTIVE' }, signal)
  return projects.map(project => {
    const fields: ProjectRow = {
      '项目号': project.code || project.id,
      '项目编号': project.code || project.id,
      '项目名称': project.name,
      '项目类型': project.businessCategoryCode || null,
      '项目状态': project.status || (project.active ? 'ACTIVE' : 'ARCHIVED'),
      '状态': project.status || (project.active ? 'ACTIVE' : 'ARCHIVED'),
      '业务大类': project.businessCategoryCode || null,
      '项目工程类别': project.engineeringTypeCode || null,
      '工程类型': project.engineeringTypeCode || null,
      '项目所在地': project.location,
    }
    return { id: project.id, fields, details: {}, paymentDates: [] }
  })
}
