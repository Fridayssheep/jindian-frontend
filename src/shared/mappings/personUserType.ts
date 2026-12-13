const userTypeLabels: ReadonlyMap<string, string> = new Map([
  ['INTERNAL', '内部人员'],
  ['EXTERNAL', '外部人员'],
])

/** 历史人员类型可包含自由文本，原样展示。 */
export function personUserTypeLabel(value: string | null | undefined) {
  return value ? userTypeLabels.get(value) ?? value : '未填写'
}
