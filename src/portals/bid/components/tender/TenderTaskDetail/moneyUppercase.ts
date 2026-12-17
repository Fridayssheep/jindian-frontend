const digits = '零壹贰叁肆伍陆柒捌玖'
function section(value: number): string {
  let result = '', pendingZero = false
  for (let position = 3; position >= 0; position--) {
    const digit = Math.floor(value / 10 ** position) % 10
    if (digit) {
      if (pendingZero) result += '零'
      result += digits[digit]! + ['', '拾', '佰', '仟'][position]!
      pendingZero = false
    } else if (result) pendingZero = true
  }
  return result
}
/** 金额按元输入，最多十二位整数、两位小数；非法或未完成输入不生成文字。 */
export function moneyUppercase(input: string): string {
  const raw = input.trim()
  if (!/^\d{1,12}(?:\.\d{0,2})?$/.test(raw)) return ''
  const [integer = '0', decimal = ''] = raw.split('.')
  const amount = Number(integer)
  let result = ''
  for (let group = 2; group >= 0; group--) {
    const value = Math.floor(amount / 10000 ** group) % 10000
    if (!value) continue
    if (result && (value < 1000 || Math.floor(amount / 10000 ** (group + 1)) % 10000 === 0)) result += '零'
    result += section(value) + ['', '万', '亿'][group]!
  }
  result = '人民币' + (result || '零') + '元'
  const jiao = Number(decimal[0] || 0), fen = Number(decimal[1] || 0)
  if (!jiao && !fen) return result + '整'
  if (jiao) result += digits[jiao]! + '角'
  if (fen) result += (jiao ? '' : '零') + digits[fen]! + '分'
  return result
}
