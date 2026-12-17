<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { usePaymentRequest } from '../../../../shared/composable/finance/usePaymentRequest'
import { useIncomeRegistration } from '../../../../shared/composable/finance/useIncomeRegistration'
import { bidPaymentAdapter, bidIncomeAdapter } from '../../services/financeWorkflowAdapter'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'

const PaymentRequestWorkspace = defineAsyncComponent(() => import('./PaymentRequestWorkspace/PaymentRequestWorkspace.vue'))
const IncomeRegistrationWorkspace = defineAsyncComponent(() => import('./IncomeRegistrationWorkspace/IncomeRegistrationWorkspace.vue'))
const SystemLedgerWorkspace = defineAsyncComponent(() => import('./SystemLedgerWorkspace/SystemLedgerWorkspace.vue'))
const route = useRoute()
const recordId = computed(() => String(route.query.record || route.params.id || ''))
const paymentEnabled = computed(() => hasInternalSession.value && route.path.startsWith('/finance/payment-requests'))
const incomeEnabled = computed(() => hasInternalSession.value && route.path.startsWith('/finance/income-registrations'))
const incomeListEnabled = computed(() => route.path !== '/finance/income-registrations/new')
const flows = {
  PAYMENT: usePaymentRequest({ adapter: bidPaymentAdapter, recordId, enabled: paymentEnabled }),
  INCOME: useIncomeRegistration({ adapter: bidIncomeAdapter, recordId, enabled: incomeEnabled, listEnabled: incomeListEnabled }),
}
const workspace = computed(() => {
  if (route.path.startsWith('/finance/payment-requests')) return PaymentRequestWorkspace
  if (route.path.startsWith('/finance/income-registrations')) return IncomeRegistrationWorkspace
  return SystemLedgerWorkspace
})
</script>

<template>
  <component :is="workspace" :flows="flows" />
</template>
