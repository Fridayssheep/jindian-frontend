<script setup lang="ts">
import TableRowActions from '../TableRowActions/TableRowActions.vue'
import ActionButton from '../ActionButton/ActionButton.vue'
import { ref } from 'vue'
import ResourceState from '../ResourceState/ResourceState.vue'
import './DirectoryPickerDialog.scss'

interface DirectoryPickerItem { id: string; label: string; description?: string }
withDefaults(defineProps<{
  modelValue: boolean
  title: string
  keyword: string
  items: DirectoryPickerItem[]
  selectedId: string
  mode: 'select' | 'create'
  loading: boolean
  busy: boolean
  error: string
  notice?: string
  canCreate?: boolean
  createText?: string
  managementHref?: string
  confirmText: string
  confirmDisabled: boolean
  emptyText?: string
  selectionError?: string
}>(), { notice: '', canCreate: false, createText: '新建资料', managementHref: '', emptyText: '没有匹配记录', selectionError: '' })
const contentRoot = ref<HTMLElement | null>(null)
defineExpose({ contentRoot })
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:keyword': [value: string]
  select: [id: string]
  create: []
  back: []
  confirm: []
  refresh: []
}>()
function closeDialog(done: () => void) {
  // 立即通知外层关闭，避免关闭动画期间的异步响应仍被当作有效结果。
  emit('update:modelValue', false)
  done()
}
</script>

<template>
  <el-dialog class="directory-picker-dialog" :model-value="modelValue" :title="title"
    width="min(640px, calc(100vw - 32px))" align-center append-to-body :close-on-click-modal="true" :before-close="closeDialog"
    @update:model-value="emit('update:modelValue', $event)">
    <div ref="contentRoot">
    <slot name="hint" />
    <template v-if="mode === 'select'">
      <div class="directory-picker-dialog__search">
        <el-input :model-value="keyword" placeholder="搜索名称或编号" aria-label="搜索名称或编号" clearable :disabled="busy"
          @update:model-value="emit('update:keyword', $event)" />
        <el-button :loading="loading" :disabled="busy" @click="emit('refresh')">刷新</el-button>
      </div>
      <slot name="search-controls" />
      <div class="directory-picker-dialog__selection-area" :class="{ 'is-invalid': !!selectionError }" data-validation-field="selectionId" :data-validation-error="selectionError ? 'true' : undefined" :tabindex="selectionError ? 0 : undefined">
      <ResourceState :loading="false" :error="error" @retry="emit('refresh')">
        <el-table v-loading="loading" :data="items" row-key="id" max-height="220" :empty-text="emptyText"
          :row-class-name="({ row }: { row: DirectoryPickerItem }) => row.id === selectedId ? 'directory-picker-dialog__selected' : ''"
          @row-click="(row: DirectoryPickerItem) => !busy && !loading && emit('select', row.id)">
          <el-table-column prop="label" label="名称" min-width="180" />
          <el-table-column prop="description" label="编号" width="130" />
          <el-table-column label="操作" width="70"><template #default="{ row }"><TableRowActions>
            <ActionButton :disabled="busy || loading" @click.stop="emit('select', row.id)">选择</ActionButton>
          </TableRowActions></template></el-table-column>
        </el-table>
      </ResourceState>
      <p v-if="selectionError" class="directory-picker-dialog__selection-error" role="alert">{{ selectionError }}</p>
      </div>
      <slot name="pagination" />
      <div class="directory-picker-dialog__tools">
        <ActionButton v-if="canCreate" type="primary" :disabled="busy || loading || !!error" @click="emit('create')">＋ {{ createText }}</ActionButton>
        <ActionButton v-if="managementHref" class="directory-picker-dialog__management" tag="a" :href="managementHref" target="_blank" rel="noopener noreferrer">管理资料</ActionButton>
      </div>
      <slot name="selection" />
    </template>
    <template v-else>
      <slot name="create" />
      <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon />
    </template>
    <el-alert v-if="notice" class="directory-picker-dialog__notice" type="info" :title="notice" :closable="false" show-icon />
    <slot name="validation" />
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="emit('back')">返回</el-button>
      <el-button type="primary" :loading="busy" :disabled="confirmDisabled || loading || !!error" @click="emit('confirm')">{{ confirmText }}</el-button>
    </template>
  </el-dialog>
</template>
