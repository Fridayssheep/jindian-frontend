<script setup lang="ts">
import PageHeading from '../../../../shared/components/PageHeading/PageHeading.vue'
import DocumentCenterView from '../../../../shared/pages/documents/DocumentCenterView/DocumentCenterView.vue'
import { useDocumentCenter } from '../../../../shared/composable/documents/useDocumentCenter'
import { adminDocumentCenterAdapter } from '../../services/documents/archive'
import { useAdminWorkspaceAccess } from '../../composable/useAdminWorkspaceAccess'

const context = useAdminWorkspaceAccess()
const model = useDocumentCenter({
  adapter: adminDocumentCenterAdapter,
  enabled: context.ready,
})
</script>

<template>
  <section class="admin-management-page admin-document-center-page">
    <PageHeading title="文件柜" />
    <p v-if="context.identity.isLoading.value" role="status">正在核验管理员授权…</p>
    <el-alert v-else-if="!context.admitted.value" title="需要具有全局范围的超级管理员授权，当前账号无法查看文件柜。" type="error" :closable="false" />
    <template v-else>
      <fieldset class="admin-maintenance" :disabled="!context.ready.value" :inert="!context.ready.value">
        <DocumentCenterView :model="model" />
      </fieldset>
    </template>
  </section>
</template>

<style scoped lang="scss">
.admin-document-center-page { min-width: 0; }
</style>
