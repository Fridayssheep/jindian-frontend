<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  description?: string
}>(), {
  title: '当前投标门户未启用内部 API 服务',
  description: '本页不会读取或写入演示数据。请使用已显式启用内部 API 的投标门户构建版本。',
})
</script>

<template>
  <section class="internal-api-unavailable" data-testid="internal-api-unavailable">
    <el-result icon="warning" :title="title" :sub-title="description" />
  </section>
</template>

<style scoped lang="scss" src="./InternalApiUnavailable.scss"></style>
