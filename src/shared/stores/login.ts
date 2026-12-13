import { computed, shallowRef, type Ref } from 'vue'
import { defineStore } from 'pinia'
import type { InternalIdentity } from '../services/internalSession'

export interface LoginAccountingContext {
  subjectId: string
  subjectName: string
  departmentId?: string | null
  departmentType?: string | null
  departmentVersion?: number
  linkVersion?: number
  subjectVersion?: number
  duties?: readonly string[]
  capabilities?: readonly string[]
}
export interface LoginSessionSource {
  portal: string
  identity: Readonly<Ref<InternalIdentity | null>>
  accountingContext?: Readonly<Ref<LoginAccountingContext | null>>
}

export function internalIdentityFingerprint(identity: InternalIdentity | null | undefined): string {
  if (!identity) return ''
  return JSON.stringify([identity.accountId, identity.personId || '', [...(identity.roles || [])].sort(),
    (identity.grants || []).map(grant => [grant.departmentType || '', grant.departmentId || '', grant.roleCode, grant.dataScope].join('\u0000')).sort()])
}

/** 当前主体的访问口。只引用门户已有服务端查询，不保存第二份身份或持久化会话。 */
export const useLoginStore = defineStore('login', () => {
  const source = shallowRef<LoginSessionSource | null>(null)
  const identity = computed(() => source.value?.identity.value || null)
  const currentSubject = computed(() => identity.value ? source.value?.accountingContext?.value || null : null)
  const authorizationKey = computed(() => identity.value ? JSON.stringify([
    source.value?.portal, internalIdentityFingerprint(identity.value), currentSubject.value?.subjectId || '',
    currentSubject.value?.departmentId || '', currentSubject.value?.departmentType || '',
    currentSubject.value?.departmentVersion ?? '', currentSubject.value?.linkVersion ?? '', currentSubject.value?.subjectVersion ?? '',
    [...(currentSubject.value?.duties || [])].sort(), [...(currentSubject.value?.capabilities || [])].sort(),
  ]) : '')
  const authenticated = computed(() => Boolean(identity.value))
  function bindSessionSource(next: LoginSessionSource): () => void {
    source.value = next
    return () => { if (source.value === next) source.value = null }
  }
  return { identity, currentSubject, authorizationKey, authenticated, bindSessionSource }
})
