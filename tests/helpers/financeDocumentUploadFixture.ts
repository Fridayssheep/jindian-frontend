import { expect, type Page } from '@playwright/test'

/** 财务业务附件的浏览器网络夹具，模拟原子上传命令。 */
export interface FinanceDocumentUploadMetadata {
  title?: string
  businessLink: {
    businessType: string
    businessId: string
    usageType: string | null
    idempotencyKey: string
    expectedBusinessVersion: number
    deliverableName?: string
    replaceAttachmentId?: string
  }
}

export interface CapturedFinanceDocumentUpload {
  url: string
  contentType: string
  body: string
  metadata: FinanceDocumentUploadMetadata
  documentId: string
  filename: string
  fileBytes: Buffer
  uploadedVersionId: string
  attachmentId: string
  businessVersion: number
  response: {
    document: Record<string, unknown>
    versions: Array<Record<string, unknown>>
    uploadedVersionId: string
    businessVersion: number
    businessLinks: Array<Record<string, unknown>>
  }
}

export interface FinanceDocumentUploadFixtureOptions {
  uploadedVersionId?: string
  attachmentId?: string
  /** 多次上传时用于生成带用途前缀的唯一 attachmentId（如 invoice-1）。 */
  attachmentIdPrefix?: string
  businessVersion?: number
  /** 模拟原子上传失败；不写入 uploads，便于断言调用方停止后续提交。 */
  failure?: { status: number; message: string }
  onUploaded?: (metadata: FinanceDocumentUploadMetadata, result: CapturedFinanceDocumentUpload) => void
}

export interface FinanceDocumentUploadFixture {
  uploads: CapturedFinanceDocumentUpload[]

}

function multipartMetadata(body: string): FinanceDocumentUploadMetadata {
  const marker = body.indexOf('name="metadata"')
  if (marker < 0) throw new Error('multipart 请求缺少 metadata 部分')
  const headerEnd = body.indexOf('\r\n\r\n', marker)
  const fallbackEnd = body.indexOf('\n\n', marker)
  const start = headerEnd >= 0 ? headerEnd + 4 : fallbackEnd >= 0 ? fallbackEnd + 2 : -1
  if (start < 0) throw new Error('multipart metadata 缺少头部结束标记')
  const crlfEnd = body.indexOf('\r\n--', start)
  const lfEnd = body.indexOf('\n--', start)
  const end = crlfEnd >= 0 ? crlfEnd : lfEnd
  if (end < 0) throw new Error('multipart metadata 缺少边界结束标记')
  return JSON.parse(body.slice(start, end)) as FinanceDocumentUploadMetadata
}

function multipartFilename(body: string): string {
  const fileMarker = body.indexOf('name="file"')
  if (fileMarker < 0) throw new Error('multipart 请求缺少 file 部分')
  const match = /filename="([^"]*)"/.exec(body.slice(fileMarker))
  if (!match) throw new Error('multipart 请求缺少文件 filename')
  return match[1]!
}

function multipartFileBytes(body: Buffer): Buffer {
  const boundaryEnd = body.indexOf('\r\n')
  const fileMarker = body.indexOf('name="file"')
  const headerEnd = body.indexOf('\r\n\r\n', fileMarker)
  const boundary = body.subarray(0, boundaryEnd).toString()
  const end = body.lastIndexOf(`\r\n${boundary}--`)
  if (boundaryEnd < 0 || fileMarker < 0 || headerEnd < 0 || end < headerEnd + 4) {
    throw new Error('multipart file 缺少完整文件边界')
  }
  return body.subarray(headerEnd + 4, end)
}

/** 模拟财务附件原子 documents 接口。 */
export async function installFinanceDocumentUpload(
  page: Page,
  options: FinanceDocumentUploadFixtureOptions = {},
): Promise<FinanceDocumentUploadFixture> {
  const uploads: CapturedFinanceDocumentUpload[] = []

  await page.route('**/api/internal/documents', async route => {
    const url = new URL(route.request().url())
    if (route.request().method() !== 'POST' || url.pathname !== '/api/internal/documents') return route.fallback()
    const body = route.request().postData() || ''
    const metadata = multipartMetadata(body)
    expect(Object.keys(metadata).sort()).toEqual(metadata.title ? ['businessLink', 'title'] : ['businessLink'])
    const filename = multipartFilename(body)
    const fileBytes = multipartFileBytes(route.request().postDataBuffer() || Buffer.alloc(0))
    if (options.failure) {
      return route.fulfill({ status: options.failure.status, json: { message: options.failure.message } })
    }
    const uploadedVersionId = options.uploadedVersionId || `uploaded-${metadata.businessLink.businessType.toLowerCase()}-${uploads.length + 1}`
    const attachmentId = options.attachmentId || `${options.attachmentIdPrefix || `attachment-${metadata.businessLink.businessType.toLowerCase()}`}-${uploads.length + 1}`
    const businessVersion = options.businessVersion ?? metadata.businessLink.expectedBusinessVersion + 1
    const document = {
      id: `document-${metadata.businessLink.businessType.toLowerCase()}-${uploads.length + 1}`,
      name: metadata.title || filename,
    }
    const version = {
      id: uploadedVersionId, documentId: document.id, versionNo: 1,
      attachmentId, sha256: 'a'.repeat(64), filename, mediaType: 'application/pdf', byteLength: fileBytes.length,
      createdAt: '2026-11-13T00:00:00Z',
    }
    const response = {
      document,
      versions: [version],
      uploadedVersionId,
      businessVersion,
      businessLinks: [{
        id: 'link-uploaded', linkId: 'link-uploaded', documentId: document.id,
        versionId: uploadedVersionId, versionNo: 1, businessType: metadata.businessLink.businessType,
        businessId: metadata.businessLink.businessId, usageType: metadata.businessLink.usageType,
        active: true, accessible: true,
      }],
    }
    const captured: CapturedFinanceDocumentUpload = {
      url: route.request().url(),
      contentType: route.request().headers()['content-type'] || '',
      body,
      metadata,
      documentId: document.id,
      filename,
      fileBytes,
      uploadedVersionId,
      attachmentId,
      businessVersion,
      response,
    }
    uploads.push(captured)
    options.onUploaded?.(metadata, captured)
    return route.fulfill({ status: 201, json: response })
  })

  return { uploads }
}

export interface CompleteFinanceUploadDialogOptions {
  title: string
  uploads: CapturedFinanceDocumentUpload[]
  /** 同一流程连续上传多份文件时，等待第 N 份完成。 */
  expectedUploadCount?: number
}

export async function confirmBidReceiptUpload(page: Page, uploads: CapturedFinanceDocumentUpload[]) {
  const dialog = page.getByRole('dialog', { name: '上传银行回单', exact: true })
  await expect.poll(() => uploads.length).toBeGreaterThan(0)
  await expect(dialog).toBeHidden()
  return uploads.at(-1)!
}

/** 等待业务页自动上传并绑定，返回捕获的 multipart 请求。 */
export async function completeFinanceUploadDialog(
  page: Page,
  options: CompleteFinanceUploadDialogOptions,
): Promise<CapturedFinanceDocumentUpload> {
  const dialog = page.getByRole('dialog', { name: options.title })
  const expectedUploadCount = options.expectedUploadCount ?? 1
  await expect.poll(() => options.uploads.length).toBe(expectedUploadCount)
  await expect(dialog).toBeHidden()
  return options.uploads[expectedUploadCount - 1]!
}

export interface ExpectedFinanceDocumentUpload {
  businessType: string
  businessId: string
  usageType: string
  expectedBusinessVersion?: number
  filename: string
  fileContent: string
}

/** 断言单次 multipart、metadata 业务关联与后端固定版本契约。 */
export function expectFinanceDocumentUpload(
  upload: CapturedFinanceDocumentUpload,
  expected: ExpectedFinanceDocumentUpload,
): void {
  expect(upload.contentType).toContain('multipart/form-data')
  expect(upload.body).toContain('name="metadata"')
  expect(upload.body).toContain('name="file"')
  expect(upload.body).toContain(`filename="${expected.filename}"`)
  expect(upload.body).toContain(expected.fileContent)
  expect(upload.filename).toBe(expected.filename)
  expect(upload.fileBytes).toEqual(Buffer.from(expected.fileContent))
  expect(upload.metadata).toMatchObject({
    businessLink: {
      businessType: expected.businessType,
      businessId: expected.businessId,
      usageType: expected.usageType,
    },
  })
  expect(upload.metadata.businessLink).not.toHaveProperty('submissionId')
  if (expected.expectedBusinessVersion !== undefined) {
    expect(upload.metadata.businessLink.expectedBusinessVersion).toBe(expected.expectedBusinessVersion)
  }
  expect(upload.metadata.businessLink.idempotencyKey).toMatch(new RegExp(`^${expected.businessType}:${expected.businessId}:`))
  // 只认后端本次返回的 uploadedVersionId；版本列表必须包含该固定版本及物理附件。
  expect(upload.response.uploadedVersionId).toBe(upload.uploadedVersionId)
  expect(upload.response.versions).toEqual([
    expect.objectContaining({ id: upload.uploadedVersionId, attachmentId: upload.attachmentId, filename: expected.filename }),
  ])
  expect(upload.businessVersion).toBeGreaterThan(upload.metadata.businessLink.expectedBusinessVersion)
}
