import { roleName, scopeName, statusName } from '../../../services/governanceCatalog'

export interface AuditRow {
  id: string; title: string; time: string; actor: string; request: string; detail: Record<string, unknown>
}
const labels: Record<string, string> = {
  username: '登录名', displayName: '姓名', name: '名称', subjectName: '核算主体', departmentName: '部门',
  accountName: '账户名称', bankName: '开户银行', maskedAccountNumber: '银行账号', code: '编号',
  roleCode: '角色', dataScope: '数据范围', status: '状态', reason: '原因', sortOrder: '排序',
  phone: '联系电话', email: '邮箱', positionName: '职务', effectiveFrom: '生效日期', effectiveTo: '结束日期',
}

export function parseObject(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>
  if (typeof value !== 'string') return {}
  try { return parseObject(JSON.parse(value)) } catch { return {} }
}
export function auditData(row: AuditRow) {
  const data = { ...row.detail, ...parseObject(row.detail.detail) }
  if (typeof data.detail === 'string' && !Object.keys(parseObject(data.detail)).length) {
    if (data.event_type === 'ACCOUNT_CREATED') data.username = data.detail
    if (data.event_type === 'ROLE_GRANTED') data.roleCode = data.detail
  }
  return { ...data, ...parseObject(data.after_json), ...parseObject(data.after) }
}
export function displayValue(key: string, value: unknown) {
  if (value === null || value === undefined || value === '') return '未填写'
  if (key === 'roleCode') return roleName(String(value))
  if (key === 'dataScope') return scopeName(String(value))
  if (key === 'status') return statusName(String(value))
  if (typeof value === 'boolean') return value ? '是' : '否'
  return String(value)
}
export function auditFields(row: AuditRow) {
  const data = auditData(row)
  return Object.entries(labels).filter(([key]) => data[key] !== undefined)
    .map(([key, label]) => ({ label, value: displayValue(key, data[key]) }))
}
export function auditSummary(row: AuditRow, targetName = '') {
  const data = auditData(row)
  const name = targetName || data.displayName || data.name || data.subjectName || data.accountName || data.username || data.code
  if (!name && String(data.action).startsWith('BANK_ACCOUNT_')) {
    const change = auditChanges(row).find(field => field.label === '状态')
    if (change) return `银行账户：${change.before} → ${change.after}`
  }
  return [name, data.roleCode ? roleName(String(data.roleCode)) : '', data.departmentName].filter(Boolean).join(' · ') || '查看变更详情'
}
export function auditChanges(row: AuditRow) {
  const data = { ...row.detail, ...parseObject(row.detail.detail) }
  const before = parseObject(data.before_json ?? data.before)
  const after = parseObject(data.after_json ?? data.after)
  if (String(data.action).startsWith('BANK_ACCOUNT_') && !Object.keys(after).length) {
    return [{ label: '状态', before: bankStatus(data.before_json), after: bankStatus(data.after_json) }]
  }
  return Object.entries(labels).filter(([key]) => (key in before || key in after) && before[key] !== after[key])
    .map(([key, label]) => ({ label, before: displayValue(key, before[key]), after: displayValue(key, after[key]) }))
}
function bankStatus(value: unknown) {
  if (value === null || value === undefined) return '未记录'
  try { return statusName(JSON.parse(String(value))) } catch { return '未记录' }
}
export function formatAuditTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '时间未记录'
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date).replaceAll('/', '-')
}
