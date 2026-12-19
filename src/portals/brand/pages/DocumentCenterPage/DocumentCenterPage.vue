<script setup lang="ts">
import { computed } from 'vue'
import DocumentCenterView from '../../../../shared/pages/documents/DocumentCenterView/DocumentCenterView.vue'
import { useDocumentCenter } from '../../../../shared/composable/documents/useDocumentCenter'
import { brandDocumentCenterAdapter } from '../../services/documents/archive'
import { useLoginStore } from '../../../../shared/stores/login'
import { useBrandBusinessContextStore } from '../../stores/businessContext'

const login = useLoginStore()
const contextStore = useBrandBusinessContextStore()
const model = useDocumentCenter({
  adapter: brandDocumentCenterAdapter,
  enabled: computed(() => login.authenticated && Boolean(contextStore.selectedDepartmentId)),
})
</script>

<template>
  <section class="brand-document-center-page">
    <DocumentCenterView :model="model" />
  </section>
</template>

<style scoped lang="scss">
.brand-document-center-page { min-width: 0; }
</style>
