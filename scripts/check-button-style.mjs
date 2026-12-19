import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, relative, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { babelParse, parse } from 'vue/compiler-sfc'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const normalize = path => path.replaceAll('\\', '/')
const compact = value => value.replace(/\s+/g, ' ').trim()
// 业务动作不能登记成“名称导航”绕过检查，尤其是条件文案“更换 / 选择”。
const operationLabels = new Set(['查看', '编辑', '修改', '删除', '选择', '更换', '清除', '上传', '下载', '预览', '提交', '审核', '退回', '恢复', '停用', '启用', '刷新', '移除', '添加', '新增', '完成', '查看任务', '查看申请', '查看原单', '查看详情', '重试'])
export function isOperationLabel(label) {
  if (operationLabels.has(label) || /^(?:前往|管理|配置).+/.test(label) || label === '字典诊断工具') return true
  if (!/^\{\{[\s\S]+\}\}$/.test(label) || !label.includes('?')) return false
  // 只检查条件表达式的显示分支，不能把 mode === 'people' 中的条件值当成文案。
  function isOperationBranch(node) {
    if (node?.type === 'StringLiteral') return isOperationLabel(node.value)
    if (node?.type === 'ConditionalExpression') return isOperationBranch(node.consequent) && isOperationBranch(node.alternate)
    if (node?.type === 'ParenthesizedExpression') return isOperationBranch(node.expression)
    return false
  }
  try {
    const expression = babelParse(label.slice(2, -2).trim()).program.body[0]
    return expression?.type === 'ExpressionStatement' && isOperationBranch(expression.expression)
  } catch {
    return false
  }
}
export function buttonLabel(node) {
  if (node.type === 2) return node.content
  if (node.type === 5) return `{{ ${node.content.content} }}`
  return (node.children || []).map(buttonLabel).join('')
}
function properties(node) {
  return Object.fromEntries((node.props || []).map(prop => [
    prop.type === 6 ? prop.name : `${prop.name}:${prop.arg?.content || ''}`,
    prop.type === 6 ? prop.value?.content ?? true : prop.exp?.content ?? true,
  ]))
}
async function filesIn(directory) {
  return (await Promise.all((await readdir(directory, { withFileTypes: true })).map(entry => {
    const path = resolve(directory, entry.name)
    return entry.isDirectory() ? filesIn(path) : /\.(vue|scss)$/.test(entry.name) ? [path] : []
  }))).flat()
}
export async function collectButtonSources(directory = resolve(root, 'src')) {
  const files = (await filesIn(directory)).sort()
  const buttons = [], styles = [], templates = [], failures = []
  for (const path of files) {
    const file = normalize(relative(root, path)), source = await readFile(path, 'utf8')
    if (file.endsWith('.scss')) { styles.push({ file, source }); continue }
    const { descriptor, errors } = parse(source, { filename: file })
    if (errors.length) failures.push(`${file}: ${errors.join('；')}`)
    templates.push({ file, hasTemplate: Boolean(descriptor.template) })
    for (const style of descriptor.styles) if (style.content.trim()) styles.push({ file, source: style.content })
    function visit(node, ancestors = []) {
      const tag = node.tag === 'action-button' ? 'ActionButton' : node.tag === 'table-row-actions' ? 'TableRowActions' : node.tag
      if (node.type === 1 && ['ActionButton', 'TableRowActions', 'el-button', 'ElButton', 'el-link', 'ElLink', 'button', 'a', 'router-link', 'RouterLink'].includes(tag)) {
        const column = [...ancestors].reverse().find(parent => ['el-table-column', 'ElTableColumn'].includes(parent.tag))
        buttons.push({
          file, line: node.loc.start.line, tag, label: compact(buttonLabel(node)),
          attrs: properties(node), column: column ? properties(column).label : undefined,
          inActions: ancestors.some(parent => ['TableRowActions', 'table-row-actions'].includes(parent.tag)),
        })
      }
      if (node.type === 1 && ['div', 'footer', 'section'].includes(node.tag)) {
        const siblings = (node.children || []).filter(child => ['el-button', 'ElButton'].includes(child.tag) && !['link', 'text'].some(key => key in properties(child)))
        if (siblings.length > 1 && !/\bbutton-(?:group|layout)\b/.test(String(properties(node).class || ''))) {
          failures.push(`${file}:${node.loc.start.line} 多个页面级按钮缺少 button-group/button-layout，可能叠加 gap 与 margin`)
        }
      }
      for (const child of node.children || []) visit(child, [...ancestors, node])
    }
    if (descriptor.template?.ast) visit(descriptor.template.ast)
  }
  return { templates, buttons, styles, failures }
}

export function buttonExceptionKey(item) {
  return JSON.stringify([item.file, item.tag, item.label])
}

export async function checkButtonStyles() {
  const inventory = await collectButtonSources()
  const exceptions = JSON.parse(await readFile(new URL('./check-button-style-exceptions.json', import.meta.url), 'utf8'))
  return validateButtonStyles(inventory, exceptions)
}

export function validateButtonStyles(inventory, exceptions) {
  const registry = new Map(exceptions.map(item => [buttonExceptionKey(item), { ...item, found: 0 }]))
  const failures = [...inventory.failures]
  if (!inventory.templates.length) failures.push('未扫描到 Vue 组件，请检查源码目录')
  if (registry.size !== exceptions.length) failures.push('按钮例外重复登记')
  const needsReview = button =>
    ['button', 'a', 'el-link', 'ElLink'].includes(button.tag) ||
    ['router-link', 'RouterLink'].includes(button.tag) && !button.attrs.custom ||
    ['el-button', 'ElButton'].includes(button.tag) && ['link', 'text', 'bind:link', 'bind:text'].some(key => key in button.attrs)

  for (const button of inventory.buttons) {
    const where = `${button.file}:${button.line}`, a = button.attrs
    if (needsReview(button)) {
      if (isOperationLabel(button.label)) failures.push(`${where} 业务动作必须使用 ActionButton，不能登记为导航例外：${button.label}`)
      const exception = registry.get(buttonExceptionKey(button))
      if (!exception) failures.push(`${where} 未登记的文字操作/自制控件：${button.tag} ${button.label}`)
      else exception.found++
    }
    if (button.tag === 'ActionButton') {
      const forbidden = ['link', 'text', 'size', 'plain', 'circle', 'bind:link', 'bind:text', 'bind:size', 'bind:plain', 'bind:circle']
      if (forbidden.some(key => key in a)) failures.push(`${where} ActionButton 不允许自行改变 link/text/size/plain/circle`)
      if (a.style || a['bind:style'] || /\bis-(?:link|text)\b/.test(String(a.class || ''))) failures.push(`${where} ActionButton 不允许局部 style 或链接外观类覆盖`)
      if (!button.label && !a['aria-label'] && !a['bind:aria-label']) failures.push(`${where} 纯图标操作缺少中文 aria-label`)
    }
    if (['el-button', 'ElButton'].includes(button.tag) && (['操作', '查看', '详情'].includes(button.column) || button.inActions)) {
      failures.push(`${where} 紧凑操作绕过 ActionButton：${button.label}`)
    }
    if (['el-button', 'ElButton'].includes(button.tag) && (a.size || a['bind:size']) && !registry.has(buttonExceptionKey(button))) {
      failures.push(`${where} 业务按钮不允许页面自行设置 size=${a.size || a['bind:size']}`)
    }
    if (['a', 'router-link', 'RouterLink'].includes(button.tag) && ['操作', '查看', '详情'].includes(button.column) && !a.custom) {
      failures.push(`${where} 操作列仍使用独立文字导航：${button.label}`)
    }
  }
  for (const exception of registry.values()) {
    if (!exception.reason || exception.found !== exception.count) failures.push(`${exception.file} 例外登记已失效或数量变化：${exception.label}，登记 ${exception.count}，实际 ${exception.found}`)
  }
  for (const { file, source } of inventory.styles) {
    if (['src/shared/styles/buttons.scss', 'src/shared/components/ActionButton/ActionButton.scss'].includes(file)) continue
    // 只拦截会击穿公共操作尺寸的规则；内容链接的独立换行规则允许保留。
    for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [, selector, declarations] = match
      if (!selector.split(',').some(part => /\.el-button|\.action-button/.test(part) && !/\.is-link/.test(part))) continue
      if (/(?:height\s*:\s*(?:auto|\d+px)|font-size\s*:|padding(?:-inline|-left|-right)?\s*:)/.test(declarations)) {
        failures.push(`${file}:${source.slice(0, match.index).split('\n').length} 局部样式覆盖公共按钮尺寸：${compact(selector)}`)
      }
    }
  }
  const counts = inventory.buttons.reduce((result, button) => {
    const portal = /^src\/portals\/([^/]+)\//.exec(button.file)
    const area = portal?.[1] || button.file.split('/')[1]
    const prefix = portal?.[0] || `src/${area}/`
    result[area] ||= { vueFiles: inventory.templates.filter(item => item.file.startsWith(prefix)).length, buttons: 0, compact: 0, groups: 0, exceptions: 0 }
    result[area].buttons++
    if (button.tag === 'ActionButton') result[area].compact++
    if (button.tag === 'TableRowActions') result[area].groups++
    if (needsReview(button)) result[area].exceptions++
    return result
  }, {})
  return { vueFiles: inventory.templates.length, styleFiles: inventory.styles.length, counts, exceptions: exceptions.length, failures, buttons: inventory.buttons }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = await checkButtonStyles()
  const report = process.argv.find(arg => arg.startsWith('--report='))?.slice('--report='.length)
  if (report) await writeFile(resolve(root, report), JSON.stringify(result, null, 2) + '\n')
  if (result.failures.length) {
    console.error(`按钮规范检查失败：\n${result.failures.join('\n')}`)
    process.exitCode = 1
  } else {
    console.log(`按钮规范检查通过：${result.vueFiles} 个 Vue 文件、${result.styleFiles} 份样式源，${result.exceptions} 条具名导航/壳层例外；业务文字操作及局部尺寸覆盖为 0。`)
    console.table(result.counts)
  }
}
