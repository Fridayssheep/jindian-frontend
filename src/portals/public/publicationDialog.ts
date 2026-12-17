import { actionMeta, type Publication, type PublicationFields, type StatusAction } from './publications'

type Field = HTMLInputElement | HTMLTextAreaElement

function prepareDialog(dialog: HTMLDialogElement) {
  const form = dialog.querySelector('form')!
  const fields = Array.from(form.querySelectorAll<Field>('input, textarea'))
  const count = form.querySelector<HTMLElement>('[data-count]')!
  let submitted = false
  let onSave: () => void

  function validate(field: Field) {
    const value = field.value.trim()
    const valid = !submitted || (field.name === 'maskedCode' ? /^[^*]{3}\*\*[^*]{4}$/.test(value) : Boolean(value))
    const row = field.closest<HTMLElement>('[data-validation-field]')!
    row.classList.toggle('is-error', !valid)
    field.setAttribute('aria-invalid', String(!valid))
    row.querySelector<HTMLElement>('.el-form-item__error')!.hidden = valid
    if (field instanceof HTMLTextAreaElement) count.textContent = `${field.value.length} / ${field.maxLength}`
    return valid
  }
  for (const field of fields) field.addEventListener('input', () => validate(field))
  for (const btn of dialog.querySelectorAll('[data-cancel]')) btn.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close()
  })
  form.addEventListener('submit', event => {
    event.preventDefault()
    if (!dialog.open) return
    submitted = true
    const invalid = fields.filter(field => !validate(field))
    if (invalid.length) return invalid[0]?.focus()
    dialog.close()
    onSave()
  })

  return {
    input(name: keyof PublicationFields) {
      return form.elements.namedItem(name) as HTMLInputElement
    },
    open(title: string, confirm: string, save: () => void) {
      submitted = false
      onSave = save
      dialog.querySelector('h2')!.textContent = title
      form.querySelector<HTMLButtonElement>('[type=submit]')!.textContent = confirm
      form.querySelector('textarea')!.value = ''
      for (const field of fields) validate(field)
      dialog.showModal()
      fields[0]?.focus()
    },
  }
}

export function bindPublicationDialogs(root: HTMLElement) {
  const editor = prepareDialog(root.querySelector<HTMLDialogElement>('dialog.editor')!)
  const actionDialog = root.querySelector<HTMLDialogElement>('dialog.action')!
  const action = prepareDialog(actionDialog)
  const note = actionDialog.querySelector<HTMLElement>('.dialog-prototype-note')!
  return {
    edit(item: Publication | null, save: (fields: PublicationFields, version: number) => void) {
      const version = item?.version ?? 0
      editor.input('name').value = item?.name ?? ''
      editor.input('maskedCode').value = item?.maskedCode ?? 'JDP**0000'
      editor.input('location').value = item?.location ?? ''
      editor.input('type').value = item?.type ?? ''
      editor.open(item ? '编辑发布草稿' : '新建发布草稿', item ? '保存本地草稿' : '创建本地草稿', () => save({
        name: editor.input('name').value.trim(),
        maskedCode: editor.input('maskedCode').value.trim(),
        location: editor.input('location').value.trim(),
        type: editor.input('type').value.trim(),
      }, version))
    },
    change(item: Publication, key: StatusAction, save: (version: number) => void) {
      const version = item.version
      const spec = actionMeta[key]
      note.textContent = `${spec.guidance}该按钮只改变本地合成数据，不执行真实权限、异人、版本或审计校验。`
      action.open(spec.title, spec.confirm, () => save(version))
    },
  }
}
