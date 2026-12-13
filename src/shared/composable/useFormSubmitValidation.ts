import { computed, nextTick, ref } from 'vue'

export type FormFieldErrors = Readonly<Record<string, string>>

/** 普通单行输入的回车沿用主提交；复合控件保留选项确认等自身键盘语义。 */
export async function submitFormOnEnter(event: KeyboardEvent, submit: () => unknown, disabled = false) {
  const input = event.target
  if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    || !(input instanceof HTMLInputElement)
    || !['text', 'search', 'email', 'tel', 'url', 'number', 'password'].includes(input.type)
    || input.closest('.el-select, .el-date-editor, [role="combobox"]')) return
  event.preventDefault()
  if (disabled || input.disabled || input.readOnly) return
  event.stopPropagation()
  input.blur()
  await nextTick()
  await submit()
}

/** 根节点必须位于实际弹窗内容内；定位同时照顾局部横向滚动和键盘。 */
export async function focusFirstFormError(root: HTMLElement | null, selector = '.el-form-item.is-error, [data-validation-error="true"]') {
  await nextTick()
  const first = root?.querySelector<HTMLElement>(selector)
  if (!first) return
  for (let parent = first.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement) parent.open = true
  }
  first.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' })
  const focusable = 'input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), button:not(:disabled), [tabindex="0"]'
  const target = first.querySelector<HTMLElement>('[data-validation-focus-target]')
    || (first.matches(focusable) ? first : first.querySelector<HTMLElement>(focusable))
  target?.focus({ preventScroll: true })
}

/** 仅用于组件生命周期内的动态行身份，不写入业务模型或请求。 */
export function createFormRowKey() {
  const keys = new WeakMap<object, number>()
  let sequence = 0
  return (row: object) => {
    if (!keys.has(row)) keys.set(row, ++sequence)
    return keys.get(row)!
  }
}

/** 只管理校验的显示时机和首错定位；字段规则由表单提供。 */
export function useFormSubmitValidation(issues: () => FormFieldErrors) {
  const formRoot = ref<HTMLElement | null>(null)
  const attempted = ref(false)
  const fieldErrors = computed<FormFieldErrors>(() => attempted.value ? issues() : {})
  function reset() { attempted.value = false }
  async function validate() {
    attempted.value = true
    if (!Object.values(issues()).some(Boolean)) return true
    await focusFirstFormError(formRoot.value)
    return false
  }
  return { formRoot, fieldErrors, validate, reset }
}
