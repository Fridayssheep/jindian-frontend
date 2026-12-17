<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import '../../styles/entrustment.scss'

const EntrustmentForm = defineAsyncComponent(() => import('../../components/entrustment/EntrustmentForm/EntrustmentForm.vue'))
const EntrustmentRecords = defineAsyncComponent(() => import('../../components/entrustment/EntrustmentRecords/EntrustmentRecords.vue'))
const EntrustmentDetail = defineAsyncComponent(() => import('./EntrustmentDetail/EntrustmentDetail.vue'))
const route = useRoute()
const detailId = computed(() => route.name === 'entrustment-detail' && typeof route.params.id === 'string' ? route.params.id : '')
const detailUsesPage = ref(false)
watch(detailId, () => { detailUsesPage.value = false }, { flush: 'sync' })
</script>

<template>
  <template v-if="internalIntegrationEnabled">
    <KeepAlive>
      <EntrustmentRecords v-if="route.name === 'entrustment-data' || (detailId && !detailUsesPage)" />
    </KeepAlive>
    <EntrustmentDetail v-if="detailId" :key="detailId" :id="detailId" @update:uses-page="detailUsesPage = $event" />
    <EntrustmentForm v-else-if="route.name === 'entrustment-create' || route.name === 'entrustment-edit'" />
  </template>
  <InternalApiUnavailable v-else />
</template>
