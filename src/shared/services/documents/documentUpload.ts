import { InternalAuthError, requestInternal } from '../internalSession'

/** 固定版本原生下载与内嵌预览共用内容地址。 */
export function documentVersionContentUrl(versionId: string, businessDepartmentId?: string, preview = false): string {
  const path = `/api/internal/document-versions/${encodeURIComponent(versionId)}/content`
  const query = new URLSearchParams()
  if (preview) query.set('preview', 'true')
  if (businessDepartmentId) query.set('businessDepartmentId', businessDepartmentId)
  return query.size ? `${path}?${query}` : path
}

export const documentVersionPreviewUrl = (versionId: string, businessDepartmentId?: string): string =>
  documentVersionContentUrl(versionId, businessDepartmentId, true)

/** 只用 HEAD 核验版本权限，避免失权响应被 iframe 安全头挡成空白，也不读取文件正文。 */
export async function checkDocumentVersionPreview(versionId: string, signal: AbortSignal, businessDepartmentId?: string): Promise<void> {
  try {
    await requestInternal<void>(documentVersionPreviewUrl(versionId, businessDepartmentId).slice('/api/internal/'.length), { method: 'HEAD', signal }, 'void')
  } catch (error) {
    if (error instanceof InternalAuthError) {
      if (error.status === 403) throw new Error('当前账号没有预览此文件版本的权限，请刷新后重试。')
      if (error.status === 401) throw new Error('登录已失效，请重新登录后预览。')
      if (error.status === 404) throw new Error('文件版本不存在或已不可用，请刷新后重试。')
    }
    throw error
  }
}

export function formatDocumentBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '大小未知'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${bytes} B`
}

/** multipart：metadata 为 JSON Blob，file 为原始文件；不手动设置 Content-Type，由浏览器生成 boundary。 */
export function documentMultipartBody(metadata: unknown, file: File): FormData {
  const body = new FormData()
  body.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }))
  body.append('file', file, file.name)
  return body
}

export function documentErrorMessage(error: unknown): string {
  if (error instanceof InternalAuthError) {
    if (error.status === 409) return `${error.message || '数据已被其他操作修改'}；请刷新后重试，未提交内容不会覆盖新版本。`
    if (error.status === 413) return uploadSizeError(error.message)
    if (error.status === 403) return error.message || '当前账号没有办理该文件柜操作的权限。'
    return error.message || `文件柜请求失败（${error.status}）。`
  }
  const status = (error as { status?: number } | null)?.status
  const message = error instanceof Error ? error.message : ''
  if (status === 409) return `${message || '数据已被其他操作修改'}；请刷新后重试，未提交内容不会覆盖新版本。`
  if (status === 413) return uploadSizeError(message)
  return message || '文件柜请求失败，请稍后重试。'
}

function uploadSizeError(message: string): string {
  return /超[过出限]|上限|太大/.test(message) ? message : '上传文件超过服务端大小限制，请压缩文件后重试。'
}

export function formatDocumentUploadTime(value?: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date)
}

/** 老附件元数据缺失时只用受支持的后缀；有服务端类型时以服务端为准。 */
export function nativeAttachmentMediaType(filename: string, mediaType?: string | null): string {
  if (mediaType) return mediaType
  const extension = filename.toLowerCase().split('.').pop()
  return ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' } as Record<string, string>)[extension || ''] || ''
}
