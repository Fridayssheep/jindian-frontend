<script setup lang="ts">
import ActionButton from '../../ActionButton/ActionButton.vue'
import TableRowActions from '../../TableRowActions/TableRowActions.vue'
withDefaults(defineProps<{ preview?: boolean; removable?: boolean }>(), {
  preview: true,
  removable: false,
})
const emit = defineEmits<{ preview: []; download: []; remove: [] }>()
</script>

<template>
  <TableRowActions>
  <ActionButton v-if="preview"   @click="emit('preview')">预览</ActionButton>
  <ActionButton @click="emit('download')">下载</ActionButton>
  <ActionButton v-if="removable"  type="danger" @click="emit('remove')">移除</ActionButton>
  </TableRowActions>
</template>
