import { ownerBankAccountFields } from '../../../../shared/mappings/financeBankAccount'
import { requestInternal } from '../../../../shared/services/internalSession'
import type { AccountSetBankAccountPartyKind, AccountSetManagementAdapter } from '../../../../shared/types/finance/AccountSetManagementTypes'

type CardOperations = Pick<AccountSetManagementAdapter, 'listPartyBankAccounts' | 'savePartyBankAccount' | 'setPartyBankAccountStatus' | 'deletePartyBankAccount'>

function cardDirectory(kind: AccountSetBankAccountPartyKind, partyId: string, departmentId: string) {
  if (kind !== 'OWNER' && kind !== 'AGENT') throw new Error('运营公共资料页仅支持业主和品牌银行卡')
  if (kind === 'OWNER' && !departmentId) throw new Error('无法确定业主银行卡的维护部门，请从有明确所属部门的监理任务进入。')
  return `finance/counterparty-bank-accounts/${kind}/${encodeURIComponent(partyId)}`
}

export function operationsPartyBankAccounts(taskId: string): CardOperations {
  return {
    async listPartyBankAccounts(kind, partyId, departmentId, status) {
      const path = cardDirectory(kind, partyId, departmentId)
      const query = new URLSearchParams({ status })
      if (kind === 'OWNER') query.set('departmentId', departmentId)
      return requestInternal(`${path}?${query}`)
    },
    async savePartyBankAccount(kind, partyId, form, account) {
      const path = cardDirectory(kind, partyId, form.departmentId)
      // 公共品牌归属由服务端保留；从任务进入不把任务部门写为品牌卡维护来源。
      const departmentId = kind === 'AGENT' && taskId ? null : form.departmentId || null
      const fields = kind === 'OWNER' ? { ...ownerBankAccountFields(form), departmentId } : { ...form, departmentId }
      return account
        ? requestInternal(`${path}/${encodeURIComponent(account.accountReferenceId)}`, { method: 'PUT', body: JSON.stringify({ account: fields, expectedVersion: account.version }) })
        : requestInternal(path, { method: 'POST', body: JSON.stringify({ account: fields }) })
    },
    async setPartyBankAccountStatus(kind, partyId, account, active, departmentId) {
      const path = cardDirectory(kind, partyId, departmentId)
      return requestInternal(`${path}/${encodeURIComponent(account.accountReferenceId)}/status`, {
        method: 'PUT', body: JSON.stringify({ ...(kind === 'OWNER' ? { departmentId } : {}), expectedVersion: account.version, active }),
      })
    },
    async deletePartyBankAccount(kind, partyId, account, reason, departmentId) {
      const path = cardDirectory(kind, partyId, departmentId)
      return requestInternal(`${path}/${encodeURIComponent(account.accountReferenceId)}/delete`, {
        method: 'POST', body: JSON.stringify({ ...(kind === 'OWNER' ? { departmentId } : {}), expectedVersion: account.version, reason }),
      })
    },
  }
}
