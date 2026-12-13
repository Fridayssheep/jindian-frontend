import type { BusinessAttachmentFile } from '../documents/businessFileSelection'
import type { FinanceAttachmentAdapter, FinanceRegistrationAdapter, FinanceVersionedRecord } from '../../types/finance/FinanceRegistration/FinanceRegistrationTypes'

/** 每次附件变更后读取最新版本，下一次上传或提交使用更新后的记录。 */
export async function uploadFinanceAttachments<Row extends FinanceVersionedRecord>(
  initial: Row, files: readonly BusinessAttachmentFile[], adapter: FinanceAttachmentAdapter<Row>,
): Promise<Row> {
  let row = initial
  for (const file of files) {
    await adapter.upload(row, file)
    row = await adapter.reload(row)
  }
  return row
}

export async function saveFinanceRegistration<Row extends FinanceVersionedRecord>(
  adapter: FinanceRegistrationAdapter<Row>,
): Promise<Row> {
  const draft = await adapter.saveDraft()
  const ready = await uploadFinanceAttachments(draft, [...adapter.files], adapter.attachments)
  const prepared = adapter.submit && adapter.prepareSubmission ? await adapter.prepareSubmission(ready) : ready
  return adapter.submit ? adapter.submit(prepared) : prepared
}
