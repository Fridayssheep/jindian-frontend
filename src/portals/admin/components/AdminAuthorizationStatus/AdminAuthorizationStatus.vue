<script setup lang="ts">
import { computed } from 'vue'
import { Refresh, Connection } from '@element-plus/icons-vue'
import { useAdminWorkspaceAccess } from '../../composable/useAdminWorkspaceAccess'

const { identity, capabilities, hasAdministratorGrant, ready } = useAdminWorkspaceAccess()
const isFetching = computed(() => identity.isFetching.value || capabilities.isFetching.value)
const failure = computed(() => identity.error.value || capabilities.error.value)
const refetch = () => {
  void identity.refetch.value()
  void capabilities.refetch.value()
}
const errorMessage = computed(() => failure.value instanceof Error ? failure.value.message : failure.value ? '管理员授权核验失败，请重新登录。' : '')
const label = computed(() => isFetching.value ? '管理员授权核验中'
  : errorMessage.value ? '管理员授权核验失败'
  : ready.value ? '管理员授权已核验' : '等待管理员授权核验')
</script>

<template>
  <div v-if="hasAdministratorGrant" class="admin-authorization" role="status" aria-label="管理员授权">
    <div class="admin-authorization-desktop">
      <el-tag effect="light" size="small">真实受保护接口</el-tag>
      <span class="admin-authorization-label" :class="{ 'is-error': errorMessage }" :title="label">{{ label }}</span>
      <el-button :icon="Refresh" :loading="isFetching" :disabled="isFetching" text circle aria-label="刷新管理员授权" title="刷新管理员授权" @click="refetch()" />
    </div>
    <el-popover trigger="click" placement="bottom-end" :width="300">
      <template #reference><el-button class="admin-authorization-mobile" :icon="Connection" text circle :aria-label="label" /></template>
      <div class="admin-authorization-details"><strong>{{ label }}</strong><p v-if="errorMessage" role="alert">{{ errorMessage }}</p><el-button :icon="Refresh" :loading="isFetching" @click="refetch()">刷新管理员授权</el-button></div>
    </el-popover>
  </div>
</template>

<style scoped lang="scss" src="./AdminAuthorizationStatus.scss"></style>
