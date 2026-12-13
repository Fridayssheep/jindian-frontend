import { booleanOptions, isRange, isScalar, type SearchField, type SearchParams, type SearchScalar, type SearchValue, type SearchValues } from './types'

type Check = { value?: SearchValue; error?: string }
const invalid = (error: string): Check => ({ error })
const isEmpty = (value: unknown) => value == null || (typeof value === 'string' && !value.trim())

function dateValue(value: unknown, time: boolean): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}):(\d{2}))?$/.exec(value)
  if (!match || time !== Boolean(match[4])) return false
  const [, year, month, day, hour = '00', minute = '00', second = '00'] = match
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19).replace('T', ' ') ===
    `${year}-${month}-${day} ${hour}:${minute}:${second}`
}

function decimal(value: unknown, precision?: number): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return
  const match = /^([+-]?)(\d{0,32})(?:\.(\d{0,16}))?$/.exec(String(value).trim())
  if (!match) return
  const [, sign, whole = '', fraction = ''] = match
  if ((!whole && !fraction) || (precision !== undefined && fraction.length > precision)) return
  const integer = whole.replace(/^0+/, '') || '0'
  const decimals = fraction.replace(/0+$/, '')
  return `${sign === '-' && (integer !== '0' || decimals) ? '-' : ''}${integer}${decimals ? `.${decimals}` : ''}`
}

function compareDecimal(left: string, right: string): number {
  const [leftInteger = '0', leftFraction = ''] = left.split('.')
  const [rightInteger = '0', rightFraction = ''] = right.split('.')
  const difference = BigInt(leftInteger) - BigInt(rightInteger)
  if (difference !== 0n) return difference > 0n ? 1 : -1
  if (left.startsWith('-') !== right.startsWith('-')) return left.startsWith('-') ? -1 : 1
  if (leftFraction === rightFraction) return 0
  return (leftFraction > rightFraction ? 1 : -1) * (left.startsWith('-') ? -1 : 1)
}

function checkRange(field: Extract<SearchField, { type: 'date-range' | 'datetime-range' | 'number-range' }>, input: unknown): Check {
  if (!isRange(input)) return invalid('请输入有效的范围')
  const { from, to, mode } = input
  if (isEmpty(from) && isEmpty(to)) return {}
  if (field.type === 'number-range') {
    const start = isEmpty(from) ? undefined : decimal(from, field.precision)
    const end = isEmpty(to) ? undefined : decimal(to, field.precision)
    if ((!isEmpty(from) && start === undefined) || (!isEmpty(to) && end === undefined)) {
      return invalid(field.precision === undefined ? '请输入有效数字' : `请输入有效数字，最多 ${field.precision} 位小数`)
    }
    for (const value of [start, end]) {
      if (value === undefined) continue
      const min = field.min == null ? undefined : decimal(field.min)
      const max = field.max == null ? undefined : decimal(field.max)
      if (min !== undefined && compareDecimal(value, min) < 0) return invalid(`数值不能小于 ${field.min}`)
      if (max !== undefined && compareDecimal(value, max) > 0) return invalid(`数值不能大于 ${field.max}`)
    }
    if (start !== undefined && end !== undefined && compareDecimal(start, end) > 0) return invalid('最小值不能大于最大值')
    return { value: { from: start, to: end } }
  }
  const time = field.type === 'datetime-range'
  const start = isEmpty(from) ? undefined : from
  const end = isEmpty(to) ? undefined : to
  if ((start !== undefined && !dateValue(start, time)) || (end !== undefined && !dateValue(end, time))) {
    return invalid('请输入有效的日期和时间')
  }
  if (start !== undefined && end !== undefined && String(start) > String(end)) return invalid('起始时间不能晚于结束时间')
  const effectiveMode = mode ?? field.defaultMode
  if (field.modes && !field.modes.some(option => option.value === effectiveMode)) return invalid('请选择要查询的时间字段')
  return { value: { from: start, to: end, mode: field.modes ? effectiveMode : undefined } }
}

function checkChoice(field: Extract<SearchField, { type: 'select' | 'boolean' | 'entity' }>, input: unknown, restoring: boolean): Check {
  const multiple = field.type !== 'boolean' && field.multiple === true
  if (multiple !== Array.isArray(input)) return invalid('选项格式无效')
  const options = field.type === 'boolean' ? field.options ?? booleanOptions : field.type === 'select' ? field.options : undefined
  const ready = field.type !== 'select' || field.optionsReady !== false
  const supplied = Array.isArray(input) ? input : [input]
  const values = supplied.filter(value => !isEmpty(value)).map(value => typeof value === 'string' ? value.trim() : value)
  const allowed = (value: unknown): value is SearchScalar =>
    isScalar(value) && (!ready || !options || options.some(option => option.value === value))
  if (!restoring && values.some(value => !allowed(value))) return invalid('请选择有效的选项')
  const valid = [...new Set(values.filter(allowed))]
  if (field.maxSelections !== undefined && valid.length > field.maxSelections) return invalid(`最多选择 ${field.maxSelections} 项`)
  return { value: multiple && valid.length ? valid : valid[0] }
}

function check(field: SearchField, input: unknown, restoring: boolean): Check {
  if (isEmpty(input)) return {}
  switch (field.type) {
    case 'text': {
      if (typeof input !== 'string') return invalid('请输入文字')
      const value = input.trim()
      return field.maxLength !== undefined && value.length > field.maxLength ? invalid(`最多输入 ${field.maxLength} 字`) : { value }
    }
    case 'select':
    case 'boolean':
    case 'entity':
      return checkChoice(field, input, restoring)
    case 'date':
    case 'datetime':
      return dateValue(input, field.type === 'datetime') ? { value: input } : invalid('请输入有效的日期和时间')
    case 'date-range':
    case 'datetime-range':
    case 'number-range':
      return checkRange(field, input)
    case 'custom':
      return isScalar(input) || isRange(input) || (Array.isArray(input) && input.length && input.every(isScalar))
        ? { value: input }
        : invalid('筛选条件格式无效')
  }
}

export function normalizeConditions(fields: readonly SearchField[], input: SearchValues, restoring = false) {
  const conditions: SearchValues = {}
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const result = check(field, Object.hasOwn(input, field.key) ? input[field.key] : undefined, restoring)
    if (result.error) {
      errors[field.key] = result.error
      continue
    }
    const value = result.value === undefined ? undefined : field.normalize ? field.normalize(result.value) : result.value
    if (value === undefined) continue
    const error = field.validate?.(value)
    if (error) errors[field.key] = error
    else conditions[field.key] = value
  }
  return { conditions, errors }
}

export function searchParams(fields: readonly SearchField[], conditions: SearchValues): SearchParams {
  const params: SearchParams = {}
  for (const field of fields) {
    const value = conditions[field.key]
    if (value === undefined) continue
    if (typeof field.query === 'function') {
      Object.assign(params, field.query(value))
    } else if (isScalar(value) || Array.isArray(value)) {
      params[field.query ?? field.key] = value
    } else if (isRange(value)) {
      const key = field.query ?? field.key
      if (value.from !== undefined) params[`${key}From`] = value.from
      if (value.to !== undefined) params[`${key}To`] = value.to
      if (value.mode !== undefined) params[`${key}Mode`] = value.mode
    }
  }
  return Object.fromEntries(Object.entries(params).filter(([, value]) =>
    !isEmpty(value) && (!Array.isArray(value) || value.length > 0)))
}
