import { selectedBusinessDepartment } from '../../services/http/client'
import { documentVersionPreviewUrl } from '../../../../shared/services/documents/documentUpload'
import type { Ref } from 'vue'
import { paymentReceiptAttachmentUrl, type PaymentReceiptAttachment } from '../../services/finance/registrations'

/** 投标请款凭证读取与浏览器交互；附件查询、授权命令仍由原工作区维护。 */
export function useBidPaymentAttachments(options: {
  recordId: Readonly<Ref<string>>
  attachments: Readonly<Ref<PaymentReceiptAttachment[] | undefined>>
  error: Ref<string>
}) {
  const { recordId, attachments, error: busyError } = options
  function downloadPaymentAttachment(attachment: PaymentReceiptAttachment) {
    try {
      const link = document.createElement('a')
      link.href = paymentReceiptAttachmentUrl(recordId.value, attachment)
      link.download = attachment.filename
      link.click()
    } catch (cause) { busyError.value = cause instanceof Error ? cause.message : '凭证下载失败，请稍后重试。' }
  }
  function previewPaymentAttachment(attachment: PaymentReceiptAttachment) {
    try {
      window.open(documentVersionPreviewUrl(attachment.documentVersionId, selectedBusinessDepartment()), '_blank', 'noopener')
    } catch (cause) { busyError.value = cause instanceof Error ? cause.message : '凭证预览失败，请稍后重试。' }
  }
  function openPaymentDetailAttachment(attachmentId: string, action: 'preview' | 'download') {
    const attachment = attachments.value?.find((item: PaymentReceiptAttachment) => item.attachmentId === attachmentId)
    if (!attachment) return
    if (action === 'preview') previewPaymentAttachment(attachment)
    else downloadPaymentAttachment(attachment)
  }
  return { downloadPaymentAttachment, previewPaymentAttachment, openPaymentDetailAttachment }
}
