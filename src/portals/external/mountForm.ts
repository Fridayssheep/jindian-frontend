import { createApp } from 'vue'
import { ElButton } from 'element-plus'
import EntrustmentForm from '../../components/external/EntrustmentForm.vue'
import type { EntrustmentInviteContext, ExternalEntrustmentInput } from '../../services/externalEntrustment'

export function mountForm(
  host: HTMLElement,
  context: EntrustmentInviteContext,
  submitInput: (input: ExternalEntrustmentInput) => Promise<string>,
) {
  const form = createApp(EntrustmentForm, { context, submitInput })
  // 共享的 ActionButton 通过当前应用解析 el-button。
  form.use(ElButton)
  form.mount(host)
  return () => form.unmount()
}
