<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useLoginStore } from '../../../../../shared/stores/login'
import { useBidWorkspace } from '../../../services/useBidWorkspace'
import { useFinanceDictionaries } from '../../../services/useFinanceDictionaries'
import { hasInternalSession, internalIntegrationEnabled } from '../../../services/identityaccess/sessionScope'
import { getInternalFinanceEvent } from '../../../services/finance/ledger'
import { readLedgerFromApi, readLedgerViewFromApi, readLedgerOptionsFromApi } from '../../../services/ledgerApi'
import { searchObligations, searchObligationsView } from '../../../services/tenderSettlementApi'
import { useSystemLedgerWorkspace } from '../../../../../shared/composable/finance/useSystemLedgerWorkspace'
import SystemLedgerWorkspaceView from '../../../../../shared/pages/finance/SystemLedgerWorkspaceView/SystemLedgerWorkspaceView.vue'
import InternalApiUnavailable from '../../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import ObligationDetailDrawer from '../../../components/ObligationDetailDrawer/ObligationDetailDrawer.vue'
const { authorizationKey } = storeToRefs(useLoginStore())
const model = useSystemLedgerWorkspace({
  workspace: useBidWorkspace().systemLedger,
  authorizationKey,
  enabled: computed(() => internalIntegrationEnabled && hasInternalSession.value),
  cacheKey: 'internal', dictionaries: useFinanceDictionaries(), taskLabel: '关联投标任务',
  adapter: { readLedger: readLedgerFromApi, readView: readLedgerViewFromApi, readOptions: readLedgerOptionsFromApi, readEvent: getInternalFinanceEvent, readObligations: searchObligations, readObligationView: searchObligationsView },
})
</script>
<template>
  <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
  <el-empty v-else-if="!hasInternalSession" description="请先登录后查看系统台账。" />
  <SystemLedgerWorkspaceView v-else :model="model">
    <template #obligation-detail="{ id, summary, close }"><ObligationDetailDrawer :model-value="Boolean(id)" :obligation-id="id" :summary="summary" @update:model-value="close" /></template>
  </SystemLedgerWorkspaceView>
</template>
