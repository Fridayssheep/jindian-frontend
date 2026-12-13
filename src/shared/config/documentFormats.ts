interface DocumentFormat {
  value: string
  label: string
  extensions: readonly string[]
}

/** 与服务端 DocumentFormat 对应。用于财务选档，实际内容仍由服务端校验。 */
export const documentFormats: readonly DocumentFormat[] = [
  { value: 'application/pdf', label: 'PDF 文档', extensions: ['.pdf'] },
  { value: 'image/jpeg', label: 'JPEG 图片', extensions: ['.jpg', '.jpeg', '.jpe', '.jfif'] },
  { value: 'image/png', label: 'PNG 图片', extensions: ['.png', '.apng'] },
  { value: 'image/tiff', label: 'TIFF 图片', extensions: ['.tif', '.tiff'] },
  { value: 'image/webp', label: 'WebP 图片', extensions: ['.webp'] },
  { value: 'image/gif', label: 'GIF 图片', extensions: ['.gif'] },
  { value: 'image/bmp', label: 'BMP 图片', extensions: ['.bmp', '.dib'] },
  { value: 'image/vnd.microsoft.icon', label: 'ICO 图标', extensions: ['.ico'] },
  { value: 'image/svg+xml', label: 'SVG 矢量图', extensions: ['.svg'] },
  { value: 'image/avif', label: 'AVIF 图片', extensions: ['.avif'] },
  { value: 'image/heic', label: 'HEIC 图片', extensions: ['.heic', '.heics'] },
  { value: 'image/heif', label: 'HEIF 图片', extensions: ['.heif', '.heifs'] },
  { value: 'image/jp2', label: 'JPEG 2000 图片', extensions: ['.jp2'] },
  { value: 'image/j2c', label: 'JPEG 2000 码流', extensions: ['.j2k', '.j2c', '.jpc'] },
  { value: 'image/jxl', label: 'JPEG XL 图片', extensions: ['.jxl'] },
  { value: 'image/vnd.adobe.photoshop', label: 'Photoshop 图片', extensions: ['.psd', '.psb'] },
  { value: 'image/x-adobe-dng', label: 'DNG 相机原片', extensions: ['.dng'] },
  { value: 'image/emf', label: 'EMF 矢量图', extensions: ['.emf'] },
  { value: 'image/wmf', label: 'WMF 矢量图', extensions: ['.wmf'] },
  { value: 'application/msword', label: 'Word 文档（DOC、DOT）', extensions: ['.doc', '.dot'] },
  { value: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word 文档（DOCX）', extensions: ['.docx'] },
  { value: 'application/vnd.ms-word.document.macroenabled.12', label: 'Word 宏文档（DOCM）', extensions: ['.docm'] },
  { value: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template', label: 'Word 模板（DOTX）', extensions: ['.dotx'] },
  { value: 'application/vnd.ms-word.template.macroenabled.12', label: 'Word 宏模板（DOTM）', extensions: ['.dotm'] },
  { value: 'application/rtf', label: 'RTF 文档', extensions: ['.rtf'] },
  { value: 'application/vnd.ms-excel', label: 'Excel 工作簿、模板及加载项（XLS、XLT、XLA）', extensions: ['.xls', '.xlt', '.xla'] },
  { value: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel 工作簿（XLSX）', extensions: ['.xlsx'] },
  { value: 'application/vnd.ms-excel.sheet.macroenabled.12', label: 'Excel 宏工作簿（XLSM）', extensions: ['.xlsm'] },
  { value: 'application/vnd.ms-excel.sheet.binary.macroenabled.12', label: 'Excel 二进制工作簿（XLSB）', extensions: ['.xlsb'] },
  { value: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template', label: 'Excel 模板（XLTX）', extensions: ['.xltx'] },
  { value: 'application/vnd.ms-excel.template.macroenabled.12', label: 'Excel 宏模板（XLTM）', extensions: ['.xltm'] },
  { value: 'application/vnd.ms-excel.addin.macroenabled.12', label: 'Excel 加载项（XLAM）', extensions: ['.xlam'] },
  { value: 'application/vnd.ms-powerpoint', label: 'PowerPoint 演示、放映、模板及加载项（PPT、PPS、POT、PPA）', extensions: ['.ppt', '.pps', '.pot', '.ppa'] },
  { value: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', label: 'PowerPoint 演示（PPTX）', extensions: ['.pptx'] },
  { value: 'application/vnd.ms-powerpoint.presentation.macroenabled.12', label: 'PowerPoint 宏演示（PPTM）', extensions: ['.pptm'] },
  { value: 'application/vnd.openxmlformats-officedocument.presentationml.template', label: 'PowerPoint 模板（POTX）', extensions: ['.potx'] },
  { value: 'application/vnd.ms-powerpoint.template.macroenabled.12', label: 'PowerPoint 宏模板（POTM）', extensions: ['.potm'] },
  { value: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow', label: 'PowerPoint 放映（PPSX）', extensions: ['.ppsx'] },
  { value: 'application/vnd.ms-powerpoint.slideshow.macroenabled.12', label: 'PowerPoint 宏放映（PPSM）', extensions: ['.ppsm'] },
  { value: 'application/vnd.ms-powerpoint.addin.macroenabled.12', label: 'PowerPoint 加载项（PPAM）', extensions: ['.ppam'] },
  { value: 'application/x-msaccess', label: 'Access 数据库（MDB、ACCDB）', extensions: ['.mdb', '.accdb'] },
  { value: 'application/vnd.visio', label: 'Visio 图纸、模板及模具（VSD、VST、VSS、VSW）', extensions: ['.vsd', '.vst', '.vss', '.vsw'] },
  { value: 'application/vnd.ms-visio.drawing', label: 'Visio 图纸（VSDX）', extensions: ['.vsdx'] },
  { value: 'application/vnd.ms-visio.drawing.macroenabled.12', label: 'Visio 宏图纸（VSDM）', extensions: ['.vsdm'] },
  { value: 'application/vnd.ms-visio.template', label: 'Visio 模板（VSTX）', extensions: ['.vstx'] },
  { value: 'application/vnd.ms-visio.template.macroenabled.12', label: 'Visio 宏模板（VSTM）', extensions: ['.vstm'] },
  { value: 'application/vnd.ms-visio.stencil', label: 'Visio 模具（VSSX）', extensions: ['.vssx'] },
  { value: 'application/vnd.ms-visio.stencil.macroenabled.12', label: 'Visio 宏模具（VSSM）', extensions: ['.vssm'] },
  { value: 'application/x-mspublisher', label: 'Publisher 出版物（PUB）', extensions: ['.pub'] },
  { value: 'application/onenote', label: 'OneNote 笔记（ONE、ONETOC2、ONEPKG）', extensions: ['.one', '.onetoc2', '.onepkg'] },
  { value: 'application/vnd.ms-outlook', label: 'Outlook 邮件（MSG）', extensions: ['.msg'] },
  { value: 'application/vnd.oasis.opendocument.text', label: '开放文档文字（ODT）', extensions: ['.odt'] },
  { value: 'application/vnd.oasis.opendocument.spreadsheet', label: '开放文档表格（ODS）', extensions: ['.ods'] },
  { value: 'application/vnd.oasis.opendocument.presentation', label: '开放文档演示（ODP）', extensions: ['.odp'] },
  { value: 'image/vnd.dwg', label: 'DWG 图纸', extensions: ['.dwg'] },
  { value: 'application/zip', label: 'ZIP 压缩包', extensions: ['.zip'] },
]

export const financeDocumentAccept = documentFormats
  .filter(format => format.value !== 'image/vnd.dwg' && format.value !== 'application/zip')
  .flatMap(format => format.extensions)
  .join(',')
