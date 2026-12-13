let sample: { offset: number; requestedAt: number; fromApplication: boolean } | undefined

/** 优先采用付款应用的 UTC 时间，用单调时钟计时。 */
export function observeServerTime(headers: Headers, requestedAt: number) {
  const applicationTime = Date.parse(headers.get('X-Jindian-Server-Time') ?? '')
  const fromApplication = Number.isFinite(applicationTime)
  if (sample?.fromApplication && !fromApplication) return
  const serverTime = fromApplication ? applicationTime : Date.parse(headers.get('Date') ?? '')
  if (!Number.isFinite(serverTime) || Number(headers.get('Age')) > 0) return
  const previous = sample?.fromApplication === fromApplication ? sample : undefined
  if (previous && requestedAt < previous.requestedAt) return
  let offset = serverTime - performance.now()
  // 慢响应保留已知的时间下界，服务端回拨时重新校准。HTTP Date 只有秒级精度。
  const precision = fromApplication ? 0 : 999
  if (previous && requestedAt + previous.offset <= serverTime + precision) {
    offset = Math.max(previous.offset, offset)
  }
  sample = { offset, requestedAt, fromApplication }
}

export function serverNow(): number {
  return sample ? sample.offset + performance.now() : Date.now()
}

export function localDateTimeInput(timestamp: number, precision: 'minute' | 'second'): string {
  const date = new Date(timestamp)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, precision === 'minute' ? 16 : 19)
}
