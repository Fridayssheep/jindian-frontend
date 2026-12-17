import * as apiFinanceSettlement from './finance/settlement'
import * as apiFinanceTypes from './finance/types'
import type { useSettlement, SettlementAdapter } from '../../../shared/composable/finance/useSettlement'

const commands = {
  create: apiFinanceSettlement.createInternalSettlementDraft,
  save: apiFinanceSettlement.saveInternalSettlementDraft,
  generate: apiFinanceSettlement.generateInternalSettlementSnapshot,
  reopen: apiFinanceSettlement.reopenInternalSettlementSnapshot,
  confirmZero: apiFinanceSettlement.confirmZeroInternalSettlementSnapshot,
}
const snapshotActions = { save: 'EDIT', generate: 'GENERATE', reopen: 'REOPEN', confirmZero: 'CONFIRM_ZERO' }
export const bidSettlementAdapter = {
  cacheKey: 'bid', basis: apiFinanceSettlement.getInternalSettlementCandidates, current: apiFinanceSettlement.getInternalCurrentSettlementSnapshot,
  history: apiFinanceSettlement.listInternalSettlementWorkflowHistory, commands,
  actionFor(name, args) {
    if (name === 'create') return null
    const payload = args[1] as { version: number }
    return { id: String(args[0]), action: snapshotActions[name], version: payload.version }
  },
  invalidate: [['internal', 'finance'], ['internal', 'tender'], ['internal', 'task-flow']],
} satisfies SettlementAdapter<apiFinanceTypes.InternalSettlementCandidateBasis, apiFinanceTypes.InternalSettlementWorkflowSnapshot, typeof commands>
export type BidSettlementFlow = ReturnType<typeof useSettlement<apiFinanceTypes.InternalSettlementCandidateBasis, apiFinanceTypes.InternalSettlementWorkflowSnapshot, typeof commands>>
