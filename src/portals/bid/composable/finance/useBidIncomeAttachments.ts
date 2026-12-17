import { selectedBusinessDepartment } from '../../services/http/client'
import { documentVersionPreviewUrl } from '../../../../shared/services/documents/documentUpload'
import type { BusinessAttachmentFile } from '../../../../shared/services/documents/businessFileSelection'
import type { Ref } from 'vue'
import type { bindBidFinanceCommands } from '../../services/financeWorkflowAdapter'
import type * as apiTypesFinanceTypes from '../../services/finance/types'
import type * as apiTypesFinanceRegistrations from '../../services/finance/registrations'
import { uploadFinanceAttachments } from '../../../../shared/services/finance/saveFinanceRegistration'
import { incomeRecordAttachmentDownloadUrl } from '../../services/finance/registrations'
import { uploadFinanceDocumentAttachment } from '../../../../shared/services/documents/financeDocumentAttachment'

type Commands = Pick<ReturnType<typeof bindBidFinanceCommands>, 'getInternalFinanceRecord'>

/** 投标收款附件办理，不持有查询或第二份记录缓存。 */
export function useBidIncomeAttachments(options: {
  api: Commands
  id: Readonly<Ref<string>>
  file: Ref<BusinessAttachmentFile | null>
  error: Ref<string>
  attachments: Readonly<Ref<apiTypesFinanceRegistrations.IncomeReceiptAttachment[] | undefined>>
  prefix: Readonly<Ref<readonly unknown[]>>
}) {
  const { api, id, file, error, attachments, prefix } = options
  async function uploadFile(row: apiTypesFinanceTypes.InternalFinanceWorkflow, selectedFile: BusinessAttachmentFile) {
    const authorization = JSON.stringify(prefix.value)
    const current = await api.getInternalFinanceRecord('INCOME', row.id)
    if (!current.allowedActions?.includes('ATTACH')) throw new Error('当前账号没有上传银行回单的权限，请刷新记录后重试')
    if (authorization !== JSON.stringify(prefix.value)) throw new Error('登录主体或授权范围已变化，请刷新后重试。')
    const uploaded = await uploadFinanceDocumentAttachment({
      kind: 'INCOME',
      recordId: row.id,
      recordVersion: current.version,
      file: selectedFile,
      purpose: 'EVIDENCE',
    })
    if (file.value === selectedFile) file.value = null
    return uploaded
  }
  async function upload(row: apiTypesFinanceTypes.InternalFinanceWorkflow) {
    return uploadFinanceAttachments(row, file.value ? [file.value] : [], { upload: uploadFile, reload: row => api.getInternalFinanceRecord('INCOME', row.id) })
  }
  function viewAttachment(a:apiTypesFinanceRegistrations.IncomeReceiptAttachment,preview:boolean){
    try{
      const url=incomeRecordAttachmentDownloadUrl(id.value,a)
      if(preview)window.open(documentVersionPreviewUrl(a.documentVersionId, selectedBusinessDepartment()),'_blank','noopener')
      else{const link=document.createElement('a');link.href=url;link.download=a.originalFilename;link.click()}
    }catch(e){error.value=e instanceof Error?e.message:'凭证下载失败，请稍后重试。'}
  }
  function openIncomeDetailAttachment(attachmentId:string,action:'preview'|'download'){
    const attachment=attachments.value?.find((item:apiTypesFinanceRegistrations.IncomeReceiptAttachment)=>item.attachmentId===attachmentId)
    if(attachment)viewAttachment(attachment,action==='preview')
  }
  return { upload, uploadFile, viewAttachment, openIncomeDetailAttachment }
}
