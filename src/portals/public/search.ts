export interface Filters { name: string; location: string }

interface SearchOptions {
  onChange: (filters: Filters | null) => void
  onInvalid: (message: string) => void
  resetDraftOnLastChip?: boolean
}

export function bindSearch(root: HTMLElement, options: SearchOptions) {
  const panel = root.querySelector<HTMLElement>('.list-search-panel')!
  const form = panel.querySelector('form')!
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!
  const chips = panel.querySelector<HTMLElement>('.list-search-applied')!
  const keys = ['name', 'location'] as const
  const inputs = {
    name: form.querySelector<HTMLInputElement>('[name=name]')!,
    location: form.querySelector<HTMLInputElement>('[name=location]')!,
  }
  const tags = {
    name: chips.querySelector<HTMLElement>('[data-filter=name]')!,
    location: chips.querySelector<HTMLElement>('[data-filter=location]')!,
  }
  // Editing a draft never changes the query behind an already-applied chip.
  let applied: Filters | null = null

  function apply(next: Filters | null) {
    applied = next
    chips.hidden = !next
    for (const key of keys) {
      tags[key].hidden = !next?.[key]
      tags[key].querySelector<HTMLElement>('[data-value]')!.textContent = next?.[key] ?? ''
    }
    options.onChange(next)
  }

  for (const key of keys) {
    form.querySelector(`[data-clear-input=${key}]`)!.addEventListener('click', () => {
      inputs[key].value = ''
      inputs[key].focus()
    })
    tags[key].querySelector('button')!.addEventListener('click', () => {
      if (!applied) return
      inputs[key].value = ''
      const remaining = { ...applied, [key]: '' }
      if (remaining.name || remaining.location) apply(remaining)
      else if (options.resetDraftOnLastChip) form.reset()
      else apply(null)
    })
  }
  form.addEventListener('submit', event => {
    event.preventDefault()
    const name = inputs.name.value.trim()
    const location = inputs.location.value.trim()
    if (!name && !location) return options.onInvalid('请输入项目名称或所在地条件后再查询')
    if ([name, location].some(value => value && Array.from(value).length < 2)) {
      return options.onInvalid('每个已填写的条件至少输入 2 个字符')
    }
    apply({ name, location })
  })
  form.addEventListener('reset', () => apply(null))
  chips.querySelector('[data-reset]')!.addEventListener('click', () => form.reset())

  return {
    setBusy(busy: boolean) {
      form.setAttribute('aria-busy', String(busy))
      submit.disabled = busy
    },
    selectName(name: string) {
      inputs.name.value = name
      inputs.location.value = ''
      apply({ name, location: '' })
    },
  }
}
