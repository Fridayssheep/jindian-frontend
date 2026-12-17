<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { useBidBusinessContext } from '../../../composable/identityaccess/useBidBusinessContext'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import {
  issueExternalEntrustmentLink, listExternalEntrustmentLinks, revokeExternalEntrustmentLink,
  type ExternalEntrustmentLinkRow,
} from '../../../services/tender/externalEntrustments'

type ShareLink = ExternalEntrustmentLinkRow & { url: string }

const { selectedContext } = useBidBusinessContext()
const queryClient = useQueryClient()
function defaultExpiry() { return new Date(Date.now() + 7 * 86400000) }
const expiresAt = ref<Date | null>(defaultExpiry())
function pastDay(day: Date) { return day.getTime() < new Date().setHours(0, 0, 0, 0) }
type PickerDay = { toDate(): Date }
function todayAt(day?: PickerDay) {
  const now = new Date()
  return day?.toDate().toDateString() === now.toDateString() ? now : null
}
function before(limit: number) { return Array.from({ length: limit }, (_, index) => index) }
function disabledHours(_role: string, day?: PickerDay) {
  return before(todayAt(day)?.getHours() ?? 0)
}
function disabledMinutes(hour: number, _role: string, day?: PickerDay) {
  const now = todayAt(day)
  return now && hour === now.getHours() ? before(now.getMinutes()) : []
}
function disabledSeconds(hour: number, minute: number, _role: string, day?: PickerDay) {
  const now = todayAt(day)
  return now && hour === now.getHours() && minute === now.getMinutes() ? before(now.getSeconds() + 1) : []
}
function chooseExpiry(value: Date | null) {
  expiresAt.value = value && value.getTime() > Date.now() ? value : null
  error.value = expiresAt.value ? '' : '请选择晚于当前时间的到期时间。'
}
const open = ref(false), issued = ref<ShareLink | null>(null), qr = ref(''), message = ref(''), error = ref('')
const checkingOnOpen = ref(false)
const address = ref<HTMLTextAreaElement | null>(null)
const departmentId = computed(() => selectedContext.value?.departmentId || '')
const authorizationKey = computed(internalAuthorizationKey)
const queryKey = computed(() => ['internal', 'tender', 'external-links', authorizationKey.value, departmentId.value] as const)
const directory = useQuery({
  queryKey,
  queryFn: async ({ queryKey: [, , , identity, department], signal }) => ({
    identity,
    result: await listExternalEntrustmentLinks(department, signal),
  }),
  enabled: computed(() => hasInternalSession.value && Boolean(departmentId.value)),
  retry: false, staleTime: 0, cacheTime: 0,
})
const currentDirectory = computed(() => {
  const data = directory.data.value
  if (!hasInternalSession.value || directory.error.value || data?.identity !== authorizationKey.value) return undefined
  return data.result?.departmentId === departmentId.value ? data.result : undefined
})
const allowed = computed(() => currentDirectory.value?.canIssue === true)
const featureDisabled = computed(() => currentDirectory.value?.canIssue === false)
const records = computed(() => allowed.value ? currentDirectory.value?.links ?? [] : [])
const issue = useMutation(({ department, expiry }: { department: string; expiry: string }) => issueExternalEntrustmentLink(department, expiry), { retry: false })
const revoke = useMutation(({ department, linkId }: { department: string; linkId: string }) => revokeExternalEntrustmentLink(department, linkId), { retry: false })
const busy = computed(() => issue.isLoading.value || revoke.isLoading.value || directory.isFetching.value)
const visibleError = computed(() => error.value || directory.error.value?.message || '')
let epoch = 0
function clearShare() { issued.value = null; qr.value = ''; message.value = '' }
watch(open, () => {
  epoch++
  clearShare()
  error.value = ''
  expiresAt.value = defaultExpiry()
  checkingOnOpen.value = false
}, { flush: 'sync' })
watch([departmentId, authorizationKey], () => { open.value = false }, { flush: 'sync' })
async function openDialog() {
  if (!allowed.value) return
  open.value = true
  const current = epoch
  checkingOnOpen.value = true
  try {
    await directory.refetch.value({ cancelRefetch: true })
  } finally {
    if (current === epoch) checkingOnOpen.value = false
  }
}
function time(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium' }).format(date)
}
function shareUrl(link: ExternalEntrustmentLinkRow) {
  return new URL(`/e/${link.shortCode}`, window.location.origin).href
}
async function showLink(link: ExternalEntrustmentLinkRow) {
  const url = shareUrl(link)
  const current = epoch
  issued.value = { ...link, url }
  message.value = ''; qr.value = ''
  try {
    const image = await (await import('qrcode')).toDataURL(url, { width: 240, margin: 4 })
    if (current === epoch && issued.value?.linkId === link.linkId) qr.value = image
  } catch {
    if (current === epoch && issued.value?.linkId === link.linkId) message.value = '二维码暂无法生成，可以直接复制链接。'
  }
}
async function createLink() {
  const department = departmentId.value
  if (!allowed.value || busy.value || !department) return
  if (!expiresAt.value || expiresAt.value.getTime() <= Date.now()) { chooseExpiry(null); return }
  const current = epoch, key = queryKey.value
  error.value = ''; message.value = ''
  try {
    const result = await issue.mutateAsync({ department, expiry: expiresAt.value.toISOString() })
    if (current === epoch) await showLink(result)
  } catch (cause) {
    if (current === epoch) error.value = cause instanceof Error ? cause.message : '生成链接失败。'
  } finally { await queryClient.invalidateQueries(key) }
}
async function copy(link: ExternalEntrustmentLinkRow) {
  if (issued.value?.linkId !== link.linkId) void showLink(link)
  try {
    await navigator.clipboard.writeText(shareUrl(link))
    if (issued.value?.linkId === link.linkId) message.value = '已复制链接。'
  } catch {
    await nextTick()
    if (issued.value?.linkId !== link.linkId) return
    address.value?.focus(); address.value?.select()
    message.value = '浏览器未允许自动复制，已选中地址，请手动复制。'
  }
}
async function disableLink(linkId: string) {
  if (!allowed.value || busy.value || !departmentId.value) return
  const current = epoch, key = queryKey.value
  error.value = ''
  try {
    await revoke.mutateAsync({ department: departmentId.value, linkId })
    if (current === epoch && issued.value?.linkId === linkId) clearShare()
  } catch (cause) {
    if (current === epoch) error.value = cause instanceof Error ? cause.message : '停用链接失败。'
  } finally { await queryClient.invalidateQueries(key) }
}
</script>

<template>
  <ActionButton v-if="allowed" @click="openDialog">客户填写链接</ActionButton>
  <el-dialog v-model="open" title="客户填写链接" width="min(640px, 94vw)" destroy-on-close>
    <div class="external-links">
      <p v-if="!departmentId">请在页面顶部选择要接收委托的投标部门。</p>
      <template v-else>
        <p>接收部门：<strong>{{ selectedContext?.departmentName }}</strong></p>
        <p v-if="checkingOnOpen" role="status">正在核对链接授权…</p>
        <el-alert v-else-if="visibleError" :title="visibleError" type="error" :closable="false" show-icon />
        <p v-else-if="featureDisabled">外部投标委托暂未开放</p>
        <p v-else-if="!allowed">当前账号不能为该部门生成客户链接。</p>
        <template v-if="allowed && !checkingOnOpen">
          <div class="external-links__issue">
            <label for="external-expiry">链接到期时间</label>
            <el-date-picker id="external-expiry" :model-value="expiresAt" type="datetime" format="YYYY-MM-DD HH:mm:ss" aria-label="链接到期时间" :disabled-date="pastDay" :disabled-hours="disabledHours" :disabled-minutes="disabledMinutes" :disabled-seconds="disabledSeconds" :disabled="busy" :clearable="false" @update:model-value="chooseExpiry" />
            <ActionButton :loading="issue.isLoading.value" :disabled="busy || !expiresAt" type="primary" @click="createLink">生成新链接</ActionButton>
          </div>
          <section v-if="issued" aria-label="当前分享链接" class="external-links__share">
            <img v-if="qr" :src="qr" width="160" height="160" alt="客户填写二维码" />
            <div class="external-links__copy">
              <strong>客户填写链接</strong>
              <p>有效至 {{ time(issued.expiresAt) }}</p>
              <textarea ref="address" aria-label="客户填写链接地址" readonly rows="2" :value="issued.url" />
              <ActionButton type="primary" @click="copy(issued)">复制链接</ActionButton>
              <p v-if="message" role="status">{{ message }}</p>
            </div>
          </section>
          <h3>有效链接</h3>
          <p v-if="!records.length">当前没有有效链接。</p>
          <ul v-else>
            <li v-for="link in records" :key="link.linkId">
              <span><strong>{{ link.shortCode }}</strong><small>有效至 {{ time(link.expiresAt) }}</small></span>
              <div class="external-links__actions">
                <ActionButton @click="copy(link)">复制链接</ActionButton>
                <ActionButton @click="showLink(link)">查看二维码</ActionButton>
                <el-popconfirm title="停用后客户将无法继续通过此链接填报。" confirm-button-text="确认停用" cancel-button-text="取消" @confirm="disableLink(link.linkId)">
                  <template #reference><ActionButton :disabled="busy">停用</ActionButton></template>
                </el-popconfirm>
              </div>
            </li>
          </ul>
        </template>
      </template>
    </div>
  </el-dialog>
</template>

<style scoped lang="scss" src="./ExternalEntrustmentLinks.scss"></style>
