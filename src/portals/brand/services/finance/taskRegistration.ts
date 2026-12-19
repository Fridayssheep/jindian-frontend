import { brandRequest } from '../identityaccess/brandRequest'
import type { TaskRegistrationAvailability } from '../../../../shared/types/finance/TaskRegistrationBinding'

export function getTaskRegistrationAvailability(taskIds: string[], currentRecordId?: string): Promise<TaskRegistrationAvailability[]> {
  return brandRequest<TaskRegistrationAvailability[]>('finance/task-registration-availability', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ taskIds, currentRecordId: currentRecordId || undefined }) })
}
