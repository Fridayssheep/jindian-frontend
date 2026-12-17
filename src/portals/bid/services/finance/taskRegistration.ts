import { requestInternalR4 } from '../http/client'
import type { TaskRegistrationAvailability } from '../../../../shared/types/finance/TaskRegistrationBinding'

export async function getTaskRegistrationAvailability(taskIds: string[], departmentId: string, currentRecordId?: string): Promise<TaskRegistrationAvailability[]> {
  const result: TaskRegistrationAvailability[] = []
  for (let offset = 0; offset < taskIds.length; offset += 100) {
    const rows = await requestInternalR4<TaskRegistrationAvailability[]>('/finance/task-registration-availability', 'POST', { taskIds: taskIds.slice(offset, offset + 100), departmentId, currentRecordId: currentRecordId || null })
    if (!Array.isArray(rows)) throw new Error('任务占用状态返回异常，请刷新后重试。')
    result.push(...rows)
  }
  return result
}
