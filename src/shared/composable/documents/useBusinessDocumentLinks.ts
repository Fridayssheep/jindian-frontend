import { onScopeDispose, shallowRef, watch, type ComputedRef } from 'vue'
import { useQueryClient } from 'vue-query'
import type { BusinessDocumentAdapter } from '../../types/documents/DocumentCenterTypes'
import { selectedFileScope, type BusinessAttachmentFile } from '../../services/documents/businessFileSelection'
import type { DocumentUploadProgress } from '../../services/documents/multipartTransport'
import { documentErrorMessage } from '../../services/documents/documentUpload'
import { businessAttachmentFileError, businessLinkIdempotencyKey, uploadBusinessDocument, type BusinessDocumentLinkTarget, type BusinessDocumentUploadResult } from '../../services/documents/businessDocumentUpload'

export interface BusinessDocumentUploadRequest extends BusinessDocumentLinkTarget {
  file: BusinessAttachmentFile
  signal?: AbortSignal
}

/** 业务表单跟踪自己的提交状态，这里只负责固定版本、重试幂等及会话变化。 */
export function useBusinessDocumentLinks(
  adapter: BusinessDocumentAdapter,
  scopeKey: ComputedRef<string>,
  enabled: ComputedRef<boolean>,
) {
  const client = useQueryClient()
  const activity = shallowRef<{ file: File; progress: DocumentUploadProgress | null } | null>(null)
  let active: AbortController | null = null
  let intentKeys = new WeakMap<BusinessAttachmentFile, Map<string, string>>()

  function cancelForScopeChange() {
    if (active) { active.abort(); activity.value = null }
    active = null
    intentKeys = new WeakMap()
  }

  watch([scopeKey, enabled], cancelForScopeChange, { flush: 'sync' })
  onScopeDispose(cancelForScopeChange)

  function keyFor(file: BusinessAttachmentFile, target: BusinessDocumentLinkTarget): string {
    const fingerprint = JSON.stringify(target)
    let keys = intentKeys.get(file)
    if (!keys) {
      keys = new Map()
      intentKeys.set(file, keys)
    }
    const existing = keys.get(fingerprint)
    if (existing) return existing
    const key = businessLinkIdempotencyKey(`${target.businessType}:${target.businessId}:${target.usageType || 'NONE'}`)
    keys.set(fingerprint, key)
    return key
  }

  async function requestUpload(input: BusinessDocumentUploadRequest): Promise<BusinessDocumentUploadResult | null> {
    if (!enabled.value || !scopeKey.value || input.signal?.aborted) return null
    if (active) throw new Error('已有附件正在提交，请稍候。')
    const { file, signal, ...target } = input
    const fileError = businessAttachmentFileError(file)
    if (fileError) throw new Error(fileError)
    const scope = scopeKey.value
    const selectedScope = selectedFileScope(file)
    if (selectedScope && selectedScope !== scope) throw new Error('登录主体或授权范围已变化，请重新选择文件。')
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal?.addEventListener('abort', abort, { once: true })
    active = controller
    const isCurrent = () => active === controller && !controller.signal.aborted && enabled.value && scopeKey.value === scope
    const idempotencyKey = keyFor(file, target)
    try {
      activity.value = { file, progress: null }
      const result = await uploadBusinessDocument({
        adapter, file, link: target, idempotencyKey, signal: controller.signal,
        onProgress: progress => { if (isCurrent()) activity.value = { file, progress } },
      })
      if (!isCurrent()) return null
      void client.invalidateQueries({ queryKey: ['internal', 'document-center'] })
      return result
    } catch (error) {
      if (!isCurrent()) return null
      if ((error as { status?: number } | null)?.status === 413) throw new Error(documentErrorMessage(error), { cause: error })
      throw error
    } finally {
      signal?.removeEventListener('abort', abort)
      if (active === controller) { active = null; activity.value = null }
    }
  }

  return { requestUpload, activity }
}
