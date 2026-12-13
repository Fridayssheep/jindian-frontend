/** 浏览器原生预览类型，内容与访问权限仍由固定版本接口校验。 */
export function canPreviewDocumentMediaType(mediaType: string): boolean {
  return ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mediaType)
}

export function canPreviewDocumentFilename(filename: string): boolean {
  return /\.(pdf|png|jpe?g|webp)$/i.test(filename)
}
