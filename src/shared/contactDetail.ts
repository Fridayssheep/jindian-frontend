export const CONTACT_DETAIL_MAX_LENGTH = 64

export function isValidContactDetail(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > CONTACT_DETAIL_MAX_LENGTH) return false
  const compact = trimmed.replace(/[\s()（）-]/g, '')
  return /^(?:\+?86)?1[3-9]\d{9}$/.test(compact)
    || /^0\d{2,3}\d{7,8}$/.test(compact)
    || /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)
}

export function contactDetailError(value: string): string | null {
  if (isValidContactDetail(value)) return null
  return `请输入有效的手机号、座机或邮箱，且不超过${CONTACT_DETAIL_MAX_LENGTH}个字符。`
}
