import type { DocumentUploadProgressHandler } from '../../../../shared/services/documents/multipartTransport'
import { requestInternal, requestInternalBlob } from '../../../../shared/services/internalSession'
import { withBusinessDepartmentHeader } from '../../../../shared/types/identityaccess/businessContext'
import { useBrandBusinessContextStore } from '../../stores/businessContext'

/** 品牌业务请求必须携带当前部门；后端每请求重验，header 仅作资源选择。 */
function selectedDepartmentId(): string {
  const departmentId = useBrandBusinessContextStore().selectedDepartmentId
  if (!departmentId) throw new Error('请先选择品牌业务部门。')
  return departmentId
}

export function brandRequest<T>(path: string, init?: RequestInit, responseType: 'json' | 'void' = 'json', onUploadProgress?: DocumentUploadProgressHandler): Promise<T> {
  const departmentId = selectedDepartmentId()
  return requestInternal<T>(path, withBusinessDepartmentHeader(init, departmentId), responseType, onUploadProgress)
}

export function brandRequestBlob(path: string, init?: RequestInit): Promise<Blob> {
  return requestInternalBlob(path, withBusinessDepartmentHeader(init, selectedDepartmentId()))
}
