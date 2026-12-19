import { createServer, request as httpRequest, type Server } from 'node:http'
import type { Page } from '@playwright/test'

const streams = new WeakMap<Page, Server[]>()

/** Chromium 的浏览器下载不依赖页面 Fetch；用隔离 HTTP 文件流验证实际字节。 */
export async function installFinanceDocumentContent(page: Page, upstream: string, resolve: (versionId: string) => { bytes: Buffer; filename: string } | undefined) {
  const server = createServer((request, response) => {
    const url = new URL(request.url || '/', upstream)
    const match = /^\/api\/internal\/document-versions\/([^/]+)\/content$/.exec(url.pathname)
    if (!match) {
      const forwarded = httpRequest(new URL(request.url || '/', upstream), { method: request.method, headers: request.headers }, source => {
        response.writeHead(source.statusCode || 502, source.headers)
        source.pipe(response)
      })
      forwarded.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end() })
      request.pipe(forwarded)
      return
    }
    const file = request.method === 'GET' || request.method === 'HEAD' ? resolve(decodeURIComponent(match[1]!)) : undefined
    if (!file) { response.writeHead(404); response.end(); return }
    const preview = url.searchParams.get('preview') === 'true'
    response.writeHead(200, {
      'Content-Type': preview && file.filename.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream',
      'Content-Length': file.bytes.length,
      'Content-Disposition': `${preview ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    })
    response.end(request.method === 'HEAD' ? undefined : file.bytes)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve() })
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('隔离文件流服务未分配端口')
  streams.set(page, [...(streams.get(page) || []), server])
  return `http://127.0.0.1:${address.port}`
}

export async function closeFinanceDocumentContent(page: Page) {
  const servers = streams.get(page) || []
  streams.delete(page)
  await Promise.all(servers.map(server => new Promise<void>((resolve, reject) => { server.closeAllConnections(); server.close(error => error ? reject(error) : resolve()) })))
}
