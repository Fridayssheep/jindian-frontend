import { requestInternal } from '../../../../shared/services/internalSession'
import type { BusinessContext } from '../../../../shared/types/identityaccess/businessContext'

export function bidBusinessContextsQueryKey(identityKey: string) {
  return ['internal', 'session', 'business-contexts', 'bid', identityKey] as const
}

/** 候选由后端按当前投标门户会话返回；不接受客户端指定部门或主体。 */
export async function listBidBusinessContexts(): Promise<BusinessContext[]> {
  const rows = await requestInternal<BusinessContext[]>('auth/me/business-contexts')
  if (!Array.isArray(rows)) throw new Error('后端返回的投标业务目标格式无效，无法选择投标部门。')
  return rows
}
