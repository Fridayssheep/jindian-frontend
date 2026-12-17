<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from 'vue-query'
import FinanceBankAccountPanel from '../../../../../../shared/components/finance/FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import { maskFinanceAccountNumber } from '../../../../../../shared/mappings/financePayee'
import type { IncomeRegistrationBankFields, IncomeBankAccountCreateInput } from '../../../../../../shared/types/finance/IncomeRegistrationFormTypes'
import { internalAuthorizationKey } from '../../../../services/internalTenderQueries'
import { listFinanceCounterpartyOptions, listPartyBankAccounts, type InternalBankAccountPartyKind, type InternalPartyBankAccountDirectory, type FinanceCounterpartyOption } from '../../../../services/finance/directory'
import type { Entrustment } from '../../../../types'

const props = defineProps<{ form: Entrustment; busy: boolean; saveDraft?: () => Promise<void> }>()
type Kind = InternalBankAccountPartyKind
type Party = { kind: Kind; id: string; name: string; role?: string }
const groups: {kind: Kind; name: string}[] = [{kind: 'OWNER', name: '业主及代理机构'}, {kind: 'CUSTOMER', name: '客户'}, {kind: 'AGENT', name: '品牌公司'}]
const related = computed(() => {
  const f = props.form
  const rows: Party[] = []
  function add(kind: Kind, id: string | null | undefined, name: string, role: string) {
    if (id && !rows.some(p => p.kind === kind && p.id === id)) rows.push({kind, id, name, role})
  }
  add('OWNER', f.ownerCustomerId, f.ownerName, '业主单位')
  add('OWNER', f.tenderAgentOwnerId, f.tenderAgentName, '代理机构')
  add('AGENT', f.agencyFinanceSubjectId, f.agencyName, '承揽方')
  add('CUSTOMER', f.clientCustomerId, f.client, '客户')
  return rows
})
const partyKey = (p: Party) => p.kind + ':' + p.id
const menuOpen = ref(false)
const relatedSelection = computed(() => related.value.find(p => p.id === props.form.bondAccountPartyId && p.kind === props.form.bondAccountPartyKind))
const directories = groups.map(({kind, name}) => {
  const query = useQuery<FinanceCounterpartyOption[], Error>({
    queryKey: computed(() => ['internal', 'tender', 'bond-account-parties', internalAuthorizationKey(), props.form.department, kind]),
    queryFn: () => listFinanceCounterpartyOptions(kind, props.form.department),
    enabled: computed(() => Boolean(props.form.department && (menuOpen.value ||
      (props.form.bondAccountPartyKind === kind && !relatedSelection.value && !props.form.bondAccountPartyName)))),
    retry: false,
  })
  const options = computed<Party[]>(() => {
    const rows: FinanceCounterpartyOption[] = query.data.value || []
    return rows.filter(p => p.category === kind).map(p => ({ kind, id: p.objectId, name: p.name }))
  })
  return { kind, name, query, options }
})
const selectedParty = computed<Party | undefined>(() => {
  const f = props.form
  if (f.bondAccountPartyId && f.bondAccountPartyKind) {
    return relatedSelection.value || directories.find(d => d.kind === f.bondAccountPartyKind)?.options.value.find(p => p.id === f.bondAccountPartyId)
      || {kind: f.bondAccountPartyKind, id: f.bondAccountPartyId, name: f.bondAccountPartyName
        || '已选账套单位'}
  }
  if (f.bondAccountPartyId === '' || !f.bondType) return undefined
  if (f.bondType === 'BID_BOND' || f.bondType === '投标保证金') return related.value.find(p => p.role === '业主单位')
  const name = f.bondAccountName?.trim()
  const matching = name ? related.value.filter(p => p.name === name) : []
  if (matching.length === 1) return matching[0]
  return related.value.length === 1 ? related.value[0] : undefined
})
const choiceGroups = computed(() => {
  const relatedKeys = new Set(related.value.map(partyKey))
  const selected = selectedParty.value
  return [{ name: '本委托参与方', options: related.value }, ...directories.map(directory => {
    const options = directory.options.value.filter(p => !relatedKeys.has(partyKey(p)))
    if (selected?.kind === directory.kind && !relatedKeys.has(partyKey(selected)) && !options.some(p => p.id === selected.id)) {
      options.unshift(selected)
    }
    return { name: '账套 · ' + directory.name, options }
  })].filter(group => group.options.length)
})
const directoryLoading = computed(() => directories.some(d => d.query.isFetching.value))
const directoryErrors = computed(() => directories.filter(d => d.query.error.value).map(d => d.name + '：' + d.query.error.value!.message))
const bankQuery = useQuery<InternalPartyBankAccountDirectory, Error>({
  queryKey: computed(() => ['internal', 'tender', 'bond-account-cards', internalAuthorizationKey(), props.form.department, selectedParty.value?.kind, selectedParty.value?.id]),
  queryFn: () => listPartyBankAccounts(selectedParty.value!.kind, selectedParty.value!.id, props.form.department, 'ACTIVE'),
  enabled: computed(() => Boolean(props.form.department && selectedParty.value)), retry: false,
})
const cards = computed<InternalPartyBankAccountDirectory['accounts']>(() => bankQuery.data.value?.accounts || [])
const fields = computed(() => {
  const form = props.form
  const selectedCard = cards.value.find(card => card.accountReferenceId === form.bondAccountReferenceId)
  const bankNumber = form.bondBankNumber || selectedCard?.maskedAccountNumber || ''
  return {
    accountName: form.bondAccountName || '',
    maskedAccountNumber: form.bondAccountReferenceId ? maskFinanceAccountNumber(bankNumber) : bankNumber,
    bankName: form.bondBankName || '',
  }
})
const archiveUnavailableReason = computed(() => {
  if (!props.saveDraft) return ''
  if (!selectedParty.value) return '请先选择实际收款主体。'
  if (props.form.bondAccountReferenceId) return '已选用该主体的档案账户。'
  return ''
})
function editFields(patch: Partial<IncomeRegistrationBankFields>) {
  const f = props.form
  if (patch.maskedAccountNumber !== undefined || f.bondAccountReferenceId) {
    f.bondBankNumber = patch.maskedAccountNumber ?? fields.value.maskedAccountNumber
  }
  f.bondAccountReferenceId = ''
  if (patch.accountName !== undefined) f.bondAccountName = patch.accountName
  if (patch.bankName !== undefined) f.bondBankName = patch.bankName
}
function clearBank() {
  editFields({accountName: '', maskedAccountNumber: '', bankName: ''})
}
function selectParty(party: Party) {
  const old = selectedParty.value
  if (old && partyKey(old) !== partyKey(party) && props.form.bondAccountReferenceId) clearBank()
  Object.assign(props.form, {bondAccountPartyKind: party.kind, bondAccountPartyId: party.id, bondAccountPartyName: party.name})
}
function choose(key?: string) {
  if (!key) {
    if (props.form.bondAccountReferenceId) clearBank()
    Object.assign(props.form, {bondAccountPartyKind: undefined, bondAccountPartyId: '', bondAccountPartyName: ''})
    return
  }
  const party = choiceGroups.value.flatMap(g => g.options).find(p => partyKey(p) === key)
  if (party) selectParty(party)
}
function chooseCard(reference: string) {
  const card = cards.value.find(c => c.accountReferenceId === reference)
  if (!card) { clearBank(); return }
  if (selectedParty.value) selectParty(selectedParty.value)
  editFields({accountName: card.accountName, bankName: card.bankName, maskedAccountNumber: card.maskedAccountNumber})
  props.form.bondAccountReferenceId = card.accountReferenceId
}
watch(related, (next, old) => {
  const previous = old.find(p => p.id === props.form.bondAccountPartyId && p.kind === props.form.bondAccountPartyKind)
  if (previous && !next.some(p => partyKey(p) === partyKey(previous))) {
    clearBank()
    Object.assign(props.form, {bondAccountPartyKind: undefined, bondAccountPartyId: undefined, bondAccountPartyName: ''})
  }
})
async function register(input: IncomeBankAccountCreateInput) {
  if (!selectedParty.value || !props.saveDraft) throw new Error('当前无法从表单登记账户。')
  editFields(input)
  await props.saveDraft()
}
async function refreshAccounts() {
  if (selectedParty.value) await bankQuery.refetch.value()
}
defineExpose({ selectedParty, refreshAccounts })
</script>
<template>
  <FinanceBankAccountPanel role="RECEIPT" :fields="fields" :required="false" :busy="busy" :classification="false"
    :labels="{ accountName: '账户名称', maskedAccountNumber: '银行账号', bankName: '开户银行' }"
    :create="!saveDraft || archiveUnavailableReason ? undefined : register" :create-unavailable-reason="archiveUnavailableReason"
    :create-target="selectedParty?.name" :create-scope="[form.department, selectedParty?.kind, selectedParty?.id].join(':')" management-new-tab
    @change="editFields">
    <el-form-item label="实际收款主体">
      <el-select :model-value="selectedParty ? partyKey(selectedParty) : ''" clearable filterable
        placeholder="选择或搜索收款单位" @visible-change="menuOpen = $event" @change="choose">
        <el-option v-if="selectedParty" value="" label="暂不选择" />
        <el-option-group v-for="group in choiceGroups" :key="group.name" :label="group.name">
          <el-option v-for="p in group.options" :key="partyKey(p)" :value="partyKey(p)" :label="p.role ? p.role + ' · ' + p.name : p.name" />
        </el-option-group>
        <template v-if="directoryLoading" #footer>正在加载账套单位…</template>
      </el-select>
    </el-form-item>
    <el-form-item label="已有银行卡">
      <el-select :model-value="form.bondAccountReferenceId || ''" :disabled="!selectedParty" clearable filterable
        :loading="bankQuery.isLoading.value" placeholder="选择银行卡填入账户资料" @change="chooseCard">
        <el-option v-for="card in cards" :key="card.accountReferenceId" :value="card.accountReferenceId"
          :label="card.accountName + ' / ' + card.bankName + ' / ' + maskFinanceAccountNumber(card.maskedAccountNumber)" />
      </el-select>
    </el-form-item>
    <el-alert v-for="error in directoryErrors" :key="error" type="error" :closable="false" :title="error" />
    <el-alert v-if="bankQuery.error.value" type="error" :closable="false" :title="bankQuery.error.value.message" />
  </FinanceBankAccountPanel>
</template>
