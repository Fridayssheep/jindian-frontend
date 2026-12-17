import { api, csrfHeaders } from './client'
import { BUSINESS_DEPARTMENT_HEADER } from '../../../../shared/types/identityaccess/businessContext'
import { useBidBusinessContextStore } from '../../stores/businessContext'

/** 固定发起财务写请求时的业务部门。 */
export async function financeWorkflowWriteApi<T>(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown,
  signal?: AbortSignal,
  departmentId?: string,
): Promise<T> {
  signal?.throwIfAborted()
  // 在 await CSRF 前固定部门：等待期间切换顶部目标不能改写本次已发起请求。
  if (!departmentId) {
    try {
      departmentId = useBidBusinessContextStore().selectedDepartmentId
    } catch {
      // 未安装 Pinia 的纯函数测试不发送伪造目标。
    }
  }
  const headers: Record<string, string> = { ...await csrfHeaders() }
  signal?.throwIfAborted()
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (departmentId) headers[BUSINESS_DEPARTMENT_HEADER] = departmentId
  return api<T>(path, {
    method,
    headers,
    signal,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}
