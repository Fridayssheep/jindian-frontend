export type ProjectValue = string | number | null
export type ProjectRow = Record<string, ProjectValue>
export interface LibraryProject { id: string; fields: ProjectRow; details: Record<string, ProjectRow[]>; paymentDates: string[] }
export const listFields = ['项目号','项目名称','项目状态','业务大类','工程类型','项目所在地']
export const groups: Record<string, string[]> = {
  '项目基本信息': ['项目编号','项目名称','项目所在地','项目状态','业务大类','项目工程类别'],
}
export const detailTabs: Record<string, string[]> = {
  '保证金单据': ['支付主体','对方单位','支付本金','已核销本金','待核销本金','支付时间'],
}
export const enums: Record<string, string[]> = {
  '项目类型': ['自营','挂靠','外挂（自营）','外挂（外包）'],
  '状态': ['在建','完工','完工验收'],
  '工程类型': ['水利水电工程','市政公用工程','房屋建筑工程','地质灾害防治','矿山工程','水运工程','电力工程','公路工程','机电安装工程','冶炼工程','化工石油工程','农林工程','铁路工程','航天航空工程','通信工程'],
  '业务大类': ['项目监理','环评水保','造价审计','预算编制','建筑设计','可研与立项','项目施工','招标代理','项目代建','安全服务','全过程咨询','其他'],
  '存放状态': ['待收','存档','丢失'], '是否获奖': ['是','否'],
}
export const moneyFields = new Set(['合同价','开票额','收款额','总承额度','总承已支','二承额度','二承已支','二承待支','应收差额','利润总额','乙方合同价','乙方开票','乙方到款','乙方额度','乙方开支','乙方利润','商务额度','商务开支','商务利润','二承管理费基数','总承利润','其他收入','提现费用','开票额','税额','收款额','收支金额','应收金额','调整金额','实收金额','实付金额','应收利润'])
const codeLabels: Record<string, string> = {
  ACTIVE: '启用', ARCHIVED: '已归档', INACTIVE: '已停用',
  PROJECT_SUPERVISION: '项目监理', ARCHITECTURAL_DESIGN: '建筑设计', FEASIBILITY_APPROVAL: '可研与立项',
  ENVIRONMENT_WATER: '环评水保', COST_AUDIT: '造价审计', FULL_PROCESS_CONSULTING: '全过程咨询',
  PROJECT_AGENT: '项目代建', SAFETY_SERVICE: '安全服务', OTHER: '其他',
  WATER_RESOURCES: '水利水电工程', MUNICIPAL: '市政公用工程', BUILDING_CONSTRUCTION: '房屋建筑工程',
  GEOLOGICAL_DISASTER: '地质灾害防治', MINING: '矿山工程', ELECTRIC_POWER: '电力工程', HIGHWAY: '公路工程',
  ELECTROMECHANICAL: '机电安装工程', METALLURGY: '冶炼工程', PETROCHEMICAL: '化工石油工程', AGRICULTURE_FORESTRY: '农林工程',
  RAILWAY: '铁路工程', AEROSPACE: '航天航空工程', COMMUNICATIONS: '通信工程',
}
export function projectDisplay(value: ProjectValue | undefined): ProjectValue | undefined {
  if (typeof value !== 'string') return value
  return codeLabels[value] || value
}
export function display(value: ProjectValue | undefined) { return value == null || value === '' ? '—' : typeof value === 'number' ? value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : value }
