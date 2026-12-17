import type { BusinessAttachmentFile } from '../../../../shared/services/documents/businessFileSelection'
import type { BusinessDocumentUploadResult } from '../../../../shared/services/documents/businessDocumentUpload'
import { requireBusinessDocumentUpload } from '../../../../shared/services/documents/businessDocumentUploadCoordinator'

export interface TenderBusinessAttachmentInput {
  taskId: string
  deliverableName: string
  /** 和本次成果一起提交，使用提交前任务版本。 */
  expectedBusinessVersion: number
  file: BusinessAttachmentFile
}

/**
 * 投标业务附件固定到当前业务目标和版本，由服务端解析办理归属。
 */
export async function uploadTenderBusinessAttachment(input: TenderBusinessAttachmentInput): Promise<BusinessDocumentUploadResult> {
  return requireBusinessDocumentUpload({
    businessType: 'TASK_DELIVERABLE',
    businessId: input.taskId,
    file: input.file,
    expectedBusinessVersion: input.expectedBusinessVersion,
    deliverableName: input.deliverableName,
    usageType: null,
  })
}
