/** Business forms keep the native File until they have an eligible target. */
export type BusinessAttachmentFile = File

const localFileScopes = new WeakMap<File, string>()
export function bindLocalFileScope(file: File, scopeKey: string) {
  localFileScopes.set(file, scopeKey)
}

export function selectedFileScope(file: BusinessAttachmentFile) {
  return localFileScopes.get(file)
}

export function acceptsBusinessFile(name: string, type: string, accept = ''): boolean {
  return !accept || accept.split(',').some(raw => {
    const rule = raw.trim().toLowerCase()
    return rule.startsWith('.') ? name.toLowerCase().endsWith(rule)
      : rule.endsWith('/*') ? type.toLowerCase().startsWith(rule.slice(0, -1)) : type.toLowerCase() === rule
  })
}
