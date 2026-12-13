import type { ComputedRef, InjectionKey, ShallowRef } from 'vue'
import type { DocumentUploadProgress } from './multipartTransport'
import type { BusinessDocumentUploadRequest } from '../../composable/documents/useBusinessDocumentLinks'
import type { BusinessDocumentUploadResult } from './businessDocumentUpload'

/**
 * 业务附件上传的中性协调器：业务 service 只声明上传意图，
 * 当前门户挂载命令处理器，将原子上传结果交回发起请求的业务表单。
 *
 * 本模块只依赖类型，不导入任何门户 service；门户通过 App 把 adapter 交给 Host。
 */

/** 当前授权范围变化，调用方必须停止后续业务提交，不能把取消当成功。 */
export class BusinessUploadCancelledError extends Error {
  readonly cancelled = true
  constructor(message = '已取消上传，未提交后续业务操作。') {
    super(message)
    this.name = 'BusinessUploadCancelledError'
  }
}

export function isBusinessUploadCancelled(error: unknown): error is BusinessUploadCancelledError {
  return Boolean(error && (error as { cancelled?: boolean }).cancelled)
}

export type BusinessDocumentUploadHandler =
  (request: BusinessDocumentUploadRequest) => Promise<BusinessDocumentUploadResult | null>

let handler: BusinessDocumentUploadHandler | null = null
export const businessDocumentUploadContext: InjectionKey<{
  scope: ComputedRef<string | undefined>
  activity: Readonly<ShallowRef<{ file: File; progress: DocumentUploadProgress | null } | null>>
}> = Symbol('businessDocumentUploadContext')

/** Host 挂载时注册；返回注销函数，卸载或换门户时清空。 */
export function registerBusinessDocumentUploadHandler(
  next: BusinessDocumentUploadHandler,
): () => void {
  handler = next
  return () => {
    if (handler === next) {
      handler = null
    }
  }
}

export function requestBusinessDocumentUpload(
  request: BusinessDocumentUploadRequest,
): Promise<BusinessDocumentUploadResult | null> {
  if (!handler) {
    return Promise.reject(new Error('当前门户未准备好业务附件上传，请刷新后重试。'))
  }
  return handler(request)
}

/** 业务 service 入口：取消转换为明确异常，避免调用方继续提交下一业务节点。 */
export async function requireBusinessDocumentUpload(
  request: BusinessDocumentUploadRequest,
): Promise<BusinessDocumentUploadResult> {
  const result = await requestBusinessDocumentUpload(request)
  if (!result) throw new BusinessUploadCancelledError()
  return result
}
