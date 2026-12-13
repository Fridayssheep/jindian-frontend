export interface DocumentUploadProgress {
  loaded: number
  total: number | null
}

export type DocumentUploadProgressHandler = (progress: DocumentUploadProgress) => void

/** Multipart stays same-origin; the browser builds the boundary and reports bytes sent. */
export function postMultipart(
  url: string,
  body: FormData,
  headers: HeadersInit,
  signal?: AbortSignal | null,
  onProgress?: DocumentUploadProgressHandler,
): Promise<Response> {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    const finish = (complete: () => void) => {
      signal?.removeEventListener('abort', abort)
      complete()
    }
    xhr.upload.onprogress = event => onProgress?.({ loaded: event.loaded, total: event.lengthComputable && event.total > 0 ? event.total : null })
    xhr.onload = () => finish(() => {
      const status = xhr.status
      if (!status) { reject(new Error('上传连接已断开')); return }
      resolve(new Response(status === 204 || status === 205 || status === 304 ? null : xhr.responseText, { status }))
    })
    xhr.onerror = () => finish(() => reject(new Error('上传连接已断开')))
    xhr.onabort = () => finish(() => reject(new DOMException('Upload aborted', 'AbortError')))
    xhr.open('POST', url)
    new Headers(headers).forEach((value, key) => xhr.setRequestHeader(key, value))
    signal?.addEventListener('abort', abort, { once: true })
    try { xhr.send(body) } catch (error) { finish(() => reject(error)) }
  })
}
