<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useObligationDetail } from '../../../../../shared/composable/finance/useObligationDetail'
import ObligationDetailView from '../../../../../shared/components/finance/ObligationDetailView/ObligationDetailView.vue'
import type { ObligationDetailSummary } from '../../../../../shared/types/finance/SystemLedger'
import { getBrandTaskAssistance, taskAssistanceFinanceType } from '../../../services/taskAssistance'
import { readBrandObligationDetail } from '../../../services/finance/systemLedger'
import { useBrandBusinessContext } from '../../../composable/identityaccess/useBrandBusinessContext'
const props = defineProps<{ modelValue: boolean; obligationId: string; summary?: ObligationDetailSummary | null; enabled: boolean; authorizationKey: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const router = useRouter()
const context = useBrandBusinessContext()
let mounted = true
onBeforeUnmount(() => { mounted = false })
const detailProps = { get modelValue() { return props.modelValue }, get obligationId() { return props.obligationId }, get summary() { return props.summary || { subjectName: context.selectedContext.value?.subjectName } } }
const model = useObligationDetail(detailProps, { enabled: computed(() => props.enabled), authorizationKey: computed(() => props.authorizationKey), cacheKey: 'brand', taskActionLabel: '查看任务登记', adapter: {
  readDetail: readBrandObligationDetail,
  readDirectory: async () => ({ departmentName: context.selectedContext.value?.departmentName || '', actorNames: context.identity.value?.accountId ? { [context.identity.value.accountId]: context.identity.value.displayName } : {} }),
  openTask: async (id, isCurrent) => {
    const scope = props.authorizationKey
    const task = await getBrandTaskAssistance(id)
    const finance = taskAssistanceFinanceType(task.sourceIdentity.taskTypeCode, task.route)
    if (!finance) throw new Error('当前任务没有适用的请收款来源。')
    if (mounted && props.enabled && scope === props.authorizationKey && isCurrent()) void router.push({ path: `/finance/${finance.kind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'}`, query: { taskId: id } })
  },
  openRequest: id => { void router.push(`/finance/payment-requests/${encodeURIComponent(id)}`) },
  openSuccessor: id => { void router.push(`/finance/obligations/${encodeURIComponent(id)}`) },
} })
</script>
<template><ObligationDetailView :model="model" :model-value="modelValue" :summary="detailProps.summary" @update:model-value="emit('update:modelValue', $event)" /></template>
