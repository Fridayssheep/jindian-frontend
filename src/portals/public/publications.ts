export type PublicationStatus = '草稿' | '待审批' | '已发布' | '暂停核验' | '已撤回'
export type StatusAction = 'submit' | 'approve' | 'return' | 'suspend' | 'withdraw' | 'resubmit'
export type DemoOperator = 'A' | 'B'
export interface PublicationFields {
  name: string
  maskedCode: string
  location: string
  type: string
}

export interface Publication extends PublicationFields {
  status: PublicationStatus
  updatedAt: string
  version: number
  submittedBy: DemoOperator | null
}

export function samplePublications(): Publication[] {
  return [
    { name: '滨江智创产业园一期工程', maskedCode: 'JDP**1426', location: '浙江省杭州市滨江区', type: '房屋建筑工程', status: '已发布', updatedAt: '2026-09-18', version: 3, submittedBy: 'A' },
    { name: '西湖科创中心改造工程', maskedCode: 'JDP**2781', location: '浙江省杭州市西湖区', type: '房屋建筑工程', status: '待审批', updatedAt: '2026-09-22', version: 2, submittedBy: 'A' },
    { name: '钱塘区排涝泵站更新工程', maskedCode: 'JDP**4602', location: '浙江省杭州市钱塘区', type: '市政公用工程', status: '草稿', updatedAt: '2026-09-21', version: 1, submittedBy: null },
    { name: '余杭未来社区配套工程', maskedCode: 'JDP**7315', location: '浙江省杭州市余杭区', type: '市政公用工程', status: '暂停核验', updatedAt: '2026-09-20', version: 4, submittedBy: 'A' },
    { name: '萧山机场配套项目', maskedCode: 'JDP**9054', location: '浙江省杭州市萧山区', type: '交通运输工程', status: '已撤回', updatedAt: '2026-09-12', version: 3, submittedBy: null },
  ]
}

export const statusClass: Record<PublicationStatus, string> = {
  草稿: 'draft',
  待审批: 'pending',
  已发布: 'published',
  暂停核验: 'suspended',
  已撤回: 'withdrawn',
}

export const actionMeta: Record<StatusAction, { title: string; confirm: string; next: PublicationStatus; guidance: string }> = {
  submit: { title: '提交发布审批', confirm: '提交审批', next: '待审批', guidance: '提交后进入待审批；发布前仍须由另一位维护人员审批通过。' },
  approve: { title: '模拟异人审批通过', confirm: '模拟审批通过', next: '已发布', guidance: '本地只演示异人审批的状态流转。真实提交人与审批人关系由后端会话校验。' },
  return: { title: '退回修改', confirm: '模拟退回', next: '草稿', guidance: '退回后回到草稿状态，修改后需要重新提交。' },
  suspend: { title: '暂停核验', confirm: '模拟紧急暂停', next: '暂停核验', guidance: '暂停后从公开预览移除；恢复发布必须重新提交并经异人审批。' },
  withdraw: { title: '撤回发布', confirm: '模拟审批人撤回', next: '已撤回', guidance: '撤回后不会恢复原发布版本；如需重新发布，必须创建新版本并重新审批。' },
  resubmit: { title: '重新提交审批', confirm: '重新提交', next: '待审批', guidance: '暂停核验记录重新进入待审批，不能直接恢复为已发布。' },
}

const reviewDate = '2026-09-24'

export const transitions: Record<PublicationStatus, StatusAction[]> = {
  草稿: ['submit'],
  待审批: ['approve', 'return'],
  已发布: ['suspend', 'withdraw'],
  暂停核验: ['resubmit', 'withdraw'],
  已撤回: [],
}

export function draft(fields: PublicationFields): Publication {
  return {
    name: fields.name, maskedCode: fields.maskedCode, location: fields.location, type: fields.type,
    status: '草稿', updatedAt: reviewDate, version: 0, submittedBy: null,
  }
}

export function saveDraft(item: Publication, expectedVersion: number, fields: PublicationFields): boolean {
  if (item.version !== expectedVersion || item.status !== '草稿') return false
  Object.assign(item, fields, { updatedAt: reviewDate, version: item.version + 1 })
  return true
}

export function transition(item: Publication, expectedVersion: number, action: StatusAction, operator: DemoOperator): string | undefined {
  if (item.version !== expectedVersion || !transitions[item.status].includes(action)) return '示例记录已变化，请重新打开操作'
  if (action === 'approve' && item.submittedBy === operator) return '本地演示要求由另一位演示操作人审批'
  item.status = actionMeta[action].next
  if (action === 'submit' || action === 'resubmit') item.submittedBy = operator
  if (action === 'return') item.submittedBy = null
  item.version += 1
  item.updatedAt = reviewDate
}
