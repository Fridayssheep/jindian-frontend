export interface TaskRegistrationAvailability {
  taskId: string
  selectable: boolean
  disabledReason: string | null
  recordKind: 'PAYMENT' | 'INCOME' | null
  recordId: string | null
  recordStatus?: string | null
  recordExecutionRole?: string | null
  recordAllowedActions?: string[]
}
