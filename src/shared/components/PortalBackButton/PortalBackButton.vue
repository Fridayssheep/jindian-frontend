<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()

const fallbackPath = computed(() => {
  const configuredPath = route.meta.backTo
  if (typeof configuredPath === 'string' && configuredPath.trim()) {
    if (route.name === 'filing-tasks' && !route.params.id) return ''
    return configuredPath
  }

  const hasFinancePageIntent = route.query.edit === '1'
    || typeof route.query.taskId === 'string'
    || typeof route.query.action === 'string'
    || typeof route.query.record === 'string'
  if (hasFinancePageIntent && route.path.startsWith('/finance/payment-requests')) return '/finance/payment-requests'
  if (hasFinancePageIntent && route.path.startsWith('/finance/income-registrations')) return '/finance/income-registrations'
  return ''
})

function goBack() {
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && previous.startsWith('/') && previous !== route.fullPath) {
    void router.back()
    return
  }
  if (fallbackPath.value) void router.push(fallbackPath.value)
}
</script>

<template>
  <el-button v-if="fallbackPath" class="portal-back-button" text aria-label="返回上一页" @click="goBack">
    <el-icon><ArrowLeft /></el-icon>
    <span>返回</span>
  </el-button>
</template>

<style scoped lang="scss" src="./PortalBackButton.scss"></style>
