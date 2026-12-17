import type { InternalTaskBondContext } from './types'
import { getTenderTaskDetail, requireTenderSection } from '../task/tenderTasks'

export async function getInternalTaskBondContext(taskId: string): Promise<InternalTaskBondContext> {
  return requireTenderSection((await getTenderTaskDetail(taskId, ['bond'])).bond)
}
