import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useQueryClient } from 'vue-query'
import { uploadFinanceDocumentAttachment, type FinanceAttachmentKind, type FinanceAttachmentPurpose } from '../../services/documents/financeDocumentAttachment'
import type { FinanceAttachmentDisplayMetadata } from '../../types/finance/FinanceDocumentEvidence'
import type { FinanceEvidenceCorrection } from '../../mappings/financeDocumentEvidence'

export interface FinanceCorrectableAttachment extends FinanceAttachmentDisplayMetadata {
  attachmentId: string
  filename: string
  attachmentType: FinanceAttachmentPurpose
}

type RecordTarget = { id: string; version: number }
type Action = 'REMOVE' | 'REPLACE'

/** 只负责当前业务附件的操作意图，记录和凭证都从门户已有查询获取。 */
export function useFinanceAttachmentCorrection(options: {
  scope: Readonly<Ref<string>>
  current: () => (RecordTarget & { kind: FinanceAttachmentKind }) | null | undefined
  rows: () => readonly FinanceCorrectableAttachment[]
  remove: (kind: FinanceAttachmentKind, id: string, attachmentId: string, version: number, signal: AbortSignal) => Promise<unknown>
  refresh: (kind: FinanceAttachmentKind, id: string, correction?: FinanceEvidenceCorrection) => Promise<void>
}) {
  const queryClient = useQueryClient()
  const target = shallowRef<(RecordTarget & { kind: FinanceAttachmentKind; scope: string; row: FinanceCorrectableAttachment; action: Action }) | null>(null)
  const file = shallowRef<File | null>(null)
  const busy = ref(false)
  const error = ref('')
  let command: AbortController | undefined
  function close() {
    if (busy.value) return
    target.value = null
    file.value = null
    error.value = ''
  }
  watch(options.scope, () => {
    command?.abort()
    target.value = null
    file.value = null
    error.value = ''
  }, { flush: 'sync' })
  onScopeDispose(() => { command?.abort(); target.value = null })
  function actionRow(action: Action, attachmentId: string) {
    return options.rows().find(item => item.attachmentId === attachmentId && item.allowedActions?.includes(action))
  }
  function open(action: Action, attachmentId: string) {
    const record = options.current()
    const row = actionRow(action, attachmentId)
    if (busy.value || !record || !row) return
    file.value = null
    error.value = ''
    target.value = { id: record.id, version: record.version, kind: record.kind, scope: options.scope.value, row, action }
  }
  function pick(selected: File) {
    if (!target.value || busy.value) return
    file.value = selected
    error.value = ''
  }
  async function submit() {
    const request = target.value
    const selectedFile = file.value
    const record = options.current()
    if (!request || busy.value || request.action === 'REPLACE' && !selectedFile) return
    const isCurrent = () => target.value === request && options.scope.value === request.scope
    if (!isCurrent() || record?.id !== request.id || record.kind !== request.kind || !actionRow(request.action, request.row.attachmentId)) {
      error.value = '该附件已变化或当前不可更正，请关闭后查看该单据的最新附件。'
      return
    }
    busy.value = true
    error.value = ''
    const controller = new AbortController()
    command = controller
    try {
      const correction: FinanceEvidenceCorrection = { previousAttachmentId: request.row.attachmentId }
      if (request.action === 'REPLACE' && selectedFile) {
        const replacement = await uploadFinanceDocumentAttachment({ kind: request.kind, recordId: request.id, recordVersion: request.version,
          purpose: request.row.attachmentType, file: selectedFile, replaceAttachmentId: request.row.attachmentId, signal: controller.signal })
        correction.replacementAttachmentId = replacement.attachmentId
      } else {
        await options.remove(request.kind, request.id, request.row.attachmentId, request.version, controller.signal)
        void queryClient.invalidateQueries({ queryKey: ['internal', 'document-center'] })
      }
      if (!isCurrent()) return
      let refreshed = true
      try { await options.refresh(request.kind, request.id, correction) }
      catch { refreshed = false }
      if (!isCurrent()) return
      busy.value = false
      close()
      if (refreshed) ElMessage.success(request.action === 'REPLACE' ? '附件已替换。' : '附件已移除。')
      else ElMessage.warning('附件已经更正，但重新读取失败，请刷新单据。')
    } catch (cause) {
      if (!isCurrent()) return
      error.value = cause instanceof Error ? cause.message : '附件更正失败，请重试。'
      if ((cause as { status?: number } | null)?.status === 409) {
        try {
          await options.refresh(request.kind, request.id)
          const latest = options.current()
          if (isCurrent() && latest?.id === request.id && latest.kind === request.kind) {
            target.value = { ...request, version: latest.version }
            const stillAllowed = actionRow(request.action, request.row.attachmentId)
            error.value = stillAllowed
              ? '业务版本已变化，已刷新单据。请核对当前附件后重试。'
              : '业务版本已变化，原附件已移除或不再允许更正。请关闭后查看最新附件。'
          }
        } catch { /* 保留原错误和已选择文件，不能按未知版本自动重试。 */ }
      }
    } finally { command = undefined; busy.value = false }
  }
  return {
    view: computed(() => {
      const request = target.value
      return request ? { action: request.action, filename: request.row.filename, fileName: file.value?.name,
        busy: busy.value, error: error.value, blocked: !actionRow(request.action, request.row.attachmentId) } : null
    }),
    open, close, pick, submit,
  }
}

export type FinanceAttachmentCorrection = ReturnType<typeof useFinanceAttachmentCorrection>
