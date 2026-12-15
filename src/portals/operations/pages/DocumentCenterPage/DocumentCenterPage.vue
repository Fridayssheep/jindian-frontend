<script setup lang="ts">
import { computed } from 'vue'
import DocumentCenterView from '../../../../shared/pages/documents/DocumentCenterView/DocumentCenterView.vue'
import { useDocumentCenter } from '../../../../shared/composable/documents/useDocumentCenter'
import { operationsDocumentCenterAdapter } from '../../services/documents/archive'
import { useLoginStore } from '../../../../shared/stores/login'

const login = useLoginStore()
const model = useDocumentCenter({
  adapter: operationsDocumentCenterAdapter,
  enabled: computed(() => login.authenticated),
})
</script>

<template>
  <section class="operations-document-center-page">
    <DocumentCenterView :model="model" />
  </section>
</template>

<style scoped lang="scss">
.operations-document-center-page { min-width: 0; }
</style>
