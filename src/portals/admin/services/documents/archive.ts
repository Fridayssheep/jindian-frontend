import { request, type Project } from '../management/configuration'
import { documentListQuery } from '../../../../shared/services/documents/documentBrowse'
import type {
  DocumentCenterAdapter,
  ArchiveDocumentPage,
  ArchiveDocumentView,
} from '../../../../shared/types/documents/DocumentCenterTypes'
/** 管理门户文件柜浏览适配器；SYSTEM_ADMIN/ALL 由后端会话判定，客户端不构造授权。 */
export const adminDocumentCenterAdapter: DocumentCenterAdapter = {
  cacheKey: 'admin',
  list: filter => request<ArchiveDocumentPage>(`/api/internal/documents?${documentListQuery(filter)}`),
  detail: documentId => request<ArchiveDocumentView>(`/api/internal/documents/${encodeURIComponent(documentId)}`),
  businessLinkTarget: () => '',
  async searchProjects(keyword: string) {
    try {
      const projects = await request<Project[]>('/api/internal/foundation/projects?' + new URLSearchParams({ keyword: keyword.trim(), status: 'ACTIVE' }))
      const items = projects.filter(project => !project.archived).map(project => ({ id: project.id, label: project.standardName, description: project.projectCode }))
      return { items, error: '' }
    } catch (error) {
      return { items: [], error: error instanceof Error ? error.message : '项目候选读取失败' }
    }
  },
}
