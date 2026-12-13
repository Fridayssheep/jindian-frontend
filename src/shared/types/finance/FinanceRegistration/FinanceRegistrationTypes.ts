import type { BusinessAttachmentFile } from '../../../services/documents/businessFileSelection'
/** 通用办理序列只识别版本记录；主体、校验和 HTTP 契约由门户适配器负责。 */
export interface FinanceVersionedRecord {
  id: string
  version?: number
}

export interface FinanceAttachmentAdapter<Row extends FinanceVersionedRecord> {
  upload: (row: Row, file: BusinessAttachmentFile) => Promise<unknown>
  reload: (row: Row) => Promise<Row>
}

export interface FinanceRegistrationAdapter<Row extends FinanceVersionedRecord> {
  saveDraft: () => Promise<Row>
  files: readonly BusinessAttachmentFile[]
  attachments: FinanceAttachmentAdapter<Row>
  /** 部门来源/关系计划在附件就绪后、正式提交前准备，返回最新版本。 */
  prepareSubmission?: (row: Row) => Promise<Row>
  submit?: (row: Row) => Promise<Row>
}
