<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useLoginStore } from '../../../../shared/stores/login'
import { useSystemLedgerDictionaries } from '../../services/finance/useSystemLedgerDictionaries'
import BrandFinanceTaskBinding from './BrandFinanceTaskBinding/BrandFinanceTaskBinding.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import OwnLedgerWorkspaceView from '../../../../shared/pages/finance/OwnLedgerWorkspaceView/OwnLedgerWorkspaceView.vue'
import { useOwnLedgerWorkspace } from '../../../../shared/composable/finance/useOwnLedgerWorkspace'
import { useBrandBusinessContext } from '../../composable/identityaccess/useBrandBusinessContext'
import { useBrandFinanceWorkspace } from '../../services/useBrandFinanceWorkspace'
import { getBrandTaskAssistance } from '../../services/taskAssistance'
import * as api from '../../services/financeApi'
import * as payeeApi from '../../services/finance/payeeDirectory'

const financeApi = { ...api, ...payeeApi }

const context = useBrandBusinessContext()
const { authorizationKey } = storeToRefs(useLoginStore())
const dictionaries = useSystemLedgerDictionaries(computed(() => Boolean(context.selectedContext.value)), authorizationKey)
const model = useOwnLedgerWorkspace({
  api: financeApi,
  context,
  workspace: useBrandFinanceWorkspace(),
  getTaskAssistance: getBrandTaskAssistance,
  cacheKey: 'brand',
  routePrefix: '/finance',
})
</script>

<template>
  <OwnLedgerWorkspaceView :model="model" :finance-dictionaries="dictionaries.query.data.value?.dictionaries || []" :finance-dictionaries-loading="dictionaries.query.isLoading.value" :finance-dictionaries-error="dictionaries.query.error.value ? '财务科目未加载成功，请刷新后重试' : ''">
    <template #registration-error-task="{ taskId }">
      <RouterLink :to="{ name: 'brand-document-work-task', params: { id: taskId } }" custom v-slot="{ href }">
        <ActionButton tag="a" :href="href" target="_blank" rel="noopener noreferrer">查看关联任务</ActionButton>
      </RouterLink>
    </template>
    <template #task-binding="{ captureDraft, disabled, disabledReason, taskId, locked, pendingPrimaryTask, bindTask, clearTask, receiptAmount, receiptAmountEditable, updateReceiptAmount }"><BrandFinanceTaskBinding :kind="model.kind.value" :task-id="taskId" :pending-primary-task="pendingPrimaryTask" :locked="locked" :capture-draft="captureDraft" :disabled="disabled" :disabled-reason="disabledReason" :receipt-amount="receiptAmount" :receipt-amount-editable="receiptAmountEditable" @update:receipt-amount="updateReceiptAmount" @select="bindTask" @clear="clearTask" /></template>
  </OwnLedgerWorkspaceView>
</template>
