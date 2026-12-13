<script setup lang="ts">
import { Download } from '@element-plus/icons-vue'

defineProps<{ disabled?: boolean }>()
</script>

<template>
  <el-button type="default" :icon="Download" :disabled="disabled">导出</el-button>
</template>
