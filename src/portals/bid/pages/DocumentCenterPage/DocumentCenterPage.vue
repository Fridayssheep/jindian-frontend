<script setup lang="ts">
import { computed } from 'vue'
import DocumentCenterView from '../../../../shared/pages/documents/DocumentCenterView/DocumentCenterView.vue'
import { useDocumentCenter } from '../../../../shared/composable/documents/useDocumentCenter'
import { bidDocumentCenterAdapter } from '../../services/documents/archive'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'

const model = useDocumentCenter({
  adapter: bidDocumentCenterAdapter,
  enabled: computed(() => hasInternalSession.value),
})
</script>

<template>
  <section class="bid-document-center-page">
    <el-alert v-if="!hasInternalSession" title="当前尚未连接投标内部会话，请从登录入口进入后再使用文件柜。" type="warning" :closable="false" show-icon />
    <DocumentCenterView v-else :model="model" />
  </section>
</template>

<style scoped lang="scss">
.bid-document-center-page { min-width: 0; }
</style>
