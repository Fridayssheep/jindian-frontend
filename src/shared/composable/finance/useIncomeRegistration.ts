import { useFinanceRegistration } from './useFinanceRegistration'
import type { FinanceCommands, FinanceRegistrationOptions, FinanceWorkflowRecord } from '../../types/finance/FinanceWorkflowTypes'

export function useIncomeRegistration<Row extends FinanceWorkflowRecord, Commands extends FinanceCommands>(options: FinanceRegistrationOptions<Row, Commands>) {
  return useFinanceRegistration('INCOME', options)
}
