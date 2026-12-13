/** 导出完整筛选集合；阻止表格软件将业务文本解析为公式。 */
export function exportFinanceRows(headers: string[], rows: unknown[][], filename: string) {
  const cell = (value: unknown) => {
    const text = String(value ?? '')
    return `"${(/^\s*[=+\-@]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`
  }
  const url = URL.createObjectURL(new Blob([`\uFEFF${[headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}_${new Date().toLocaleDateString('sv-SE')}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
