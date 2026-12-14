export const publicColumns = ['项目标准名称', '脱敏项目编号', '项目所在地', '项目类型', '公开信息更新时间']

export function textRow(values: readonly string[]): HTMLTableRowElement {
  const row = document.createElement('tr')
  for (const value of values) row.insertCell().textContent = value
  return row
}

// The public API also returns an opaque identifier. Only project display fields
// are copied to the page, never the source object or identifiers in attributes.
export function projectRow(name: string, code: string, location: string, type: string, date: string) {
  const masked = /^[^*]{1,3}\*\*[^*]{4}$/.test(code) ? code : '****'
  return textRow([name, masked, location, type, date])
}
