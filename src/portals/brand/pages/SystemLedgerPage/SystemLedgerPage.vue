<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useLoginStore } from '../../../../shared/stores/login'
import { useSystemLedgerWorkspace } from '../../../../shared/composable/finance/useSystemLedgerWorkspace'
import SystemLedgerWorkspaceView from '../../../../shared/pages/finance/SystemLedgerWorkspaceView/SystemLedgerWorkspaceView.vue'
import BrandObligationDetail from './BrandObligationDetail/BrandObligationDetail.vue'
import { useBrandBusinessContext } from '../../composable/identityaccess/useBrandBusinessContext'
import { useBrandFinanceWorkspace } from '../../services/useBrandFinanceWorkspace'
import { brandSystemLedgerAdapter } from '../../services/finance/systemLedger'
import { useSystemLedgerDictionaries } from '../../services/finance/useSystemLedgerDictionaries'
import { financeError } from '../../services/financeApi'
const context = useBrandBusinessContext()
const { authorizationKey } = storeToRefs(useLoginStore())
const enabled = computed(() => Boolean(authorizationKey.value && context.selectedContext.value && !context.contextsQuery.error.value))
const router = useRouter()
const model = useSystemLedgerWorkspace({ workspace: useBrandFinanceWorkspace().systemLedger, authorizationKey, enabled, cacheKey: 'brand', adapter: { ...brandSystemLedgerAdapter, openSource: row => { if (row.workflowId && row.ledgerKind) void router.push(`/finance/${row.ledgerKind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'}/${encodeURIComponent(row.workflowId)}`) } }, dictionaries: useSystemLedgerDictionaries(enabled, authorizationKey), taskLabel: '关联任务' })
</script>
<template>
  <el-skeleton v-if="context.contextsQuery.isLoading.value" :rows="8" animated />
  <el-result v-else-if="context.contextsQuery.error.value" icon="error" title="品牌主体核验失败" :sub-title="financeError(context.contextsQuery.error.value)"><template #extra><el-button type="primary" @click="context.contextsQuery.refetch.value()">重新核验</el-button></template></el-result>
  <el-empty v-else-if="!enabled" description="请先选择有效品牌主体后查看系统台账。" />
  <template v-else>
    <SystemLedgerWorkspaceView :model="model">
      <template #obligation-detail="{ id, summary, close }"><BrandObligationDetail :model-value="Boolean(id)" :obligation-id="id" :summary="summary" :enabled="enabled" :authorization-key="authorizationKey" @update:model-value="close" /></template>
    </SystemLedgerWorkspaceView>
  </template>
</template>
