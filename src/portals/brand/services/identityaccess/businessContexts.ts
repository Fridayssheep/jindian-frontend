import { requestInternal } from '../../../../shared/services/internalSession'
import type { BusinessContext } from '../../../../shared/types/identityaccess/businessContext'

export function brandBusinessContextsQueryKey(identityKey: string) {
  return ['internal', 'session', 'business-contexts', 'brand', identityKey] as const
}

/** 候选由后端按当前品牌门户会话返回；不接受客户端指定部门或主体。 */
export async function listBrandBusinessContexts(): Promise<BusinessContext[]> {
  const rows = await requestInternal<BusinessContext[]>('auth/me/business-contexts')
  if (!Array.isArray(rows)) throw new Error('后端返回的品牌业务目标格式无效，无法选择品牌部门。')
  return rows
}
