<script setup lang="ts">
import type { StatusTagTone } from '../../labels/statusCatalog'
defineProps<{ status: string; tone: StatusTagTone }>()
</script>
<template><el-tag :type="tone" effect="light" size="small"><span class="status-dot" />{{ status }}</el-tag></template>
