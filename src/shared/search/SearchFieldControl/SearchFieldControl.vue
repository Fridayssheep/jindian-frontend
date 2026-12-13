<script setup lang="ts">
import { computed } from 'vue'
import ActionButton from '../../components/ActionButton/ActionButton.vue'
import SearchEntitySelect from '../SearchEntitySelect/SearchEntitySelect.vue'
import { booleanOptions, isRange, isScalar, selectedValues, type SearchField, type SearchOption, type SearchRange, type SearchValue } from '../types'

const props = defineProps<{
  id: string
  field: SearchField
  value?: SearchValue
  applied?: SearchValue
}>()
const emit = defineEmits<{
  change: [value: SearchValue | undefined]
  labels: [options: SearchOption[]]
  enter: []
}>()
const range = computed(() => isRange(props.value) ? props.value : {})
const time = computed(() => props.field.type === 'datetime' || props.field.type === 'datetime-range')
const dateType = computed(() => time.value ? 'datetime' : 'date')
const dateFormat = computed(() => time.value ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD')
const updateRange = (patch: Partial<SearchRange>) => emit('change', { ...range.value, ...patch })
const enter = (event: KeyboardEvent) => {
  if (event.isComposing) return
  event.preventDefault()
  emit('enter')
}
</script>

<template>
  <el-input
    v-if="field.type === 'text'"
    :id="id"
    :aria-label="field.label"
    :model-value="typeof value === 'string' ? value : ''"
    :clearable="field.clearable !== false"
    :maxlength="field.maxLength"
    :placeholder="field.placeholder ?? '请输入'"
    @update:model-value="emit('change', $event)"
    @keydown.enter="enter"
  />
  <el-select
    v-else-if="field.type === 'select' || field.type === 'boolean'"
    :id="id"
    :aria-label="field.label"
    popper-class="list-search-choice-popper"
    :multiple="field.type === 'select' && field.multiple"
    :multiple-limit="field.maxSelections"
    :filterable="field.filterable"
    :disabled="field.disabled"
    :model-value="field.type === 'select' && field.multiple ? selectedValues(value) : selectedValues(value)[0]"
    :clearable="field.clearable !== false"
    :placeholder="field.placeholder ?? '全部'"
    :loading="field.optionsReady === false && !field.retryOptions"
    no-data-text="暂无选项"
    collapse-tags
    collapse-tags-tooltip
    @update:model-value="emit('change', $event)"
  >
    <el-option v-for="option of field.options ?? (field.type === 'boolean' ? booleanOptions : [])"
      :key="String(option.value)" :value="option.value" :label="option.label" />
    <template v-if="field.retryOptions" #footer>
      <ActionButton @mousedown.prevent @click="field.retryOptions()">选项读取失败，重试</ActionButton>
    </template>
  </el-select>
  <SearchEntitySelect
    v-else-if="field.type === 'entity'" :id="id" :field="field" :value="value" :applied="applied"
    @change="emit('change', $event)" @labels="emit('labels', $event)"
  />
  <el-date-picker
    v-else-if="field.type === 'date' || field.type === 'datetime'"
    :id="id" :aria-label="field.label"
    :type="dateType" :value-format="dateFormat"
    :model-value="typeof value === 'string' ? value : ''"
    :clearable="field.clearable !== false"
    :placeholder="field.placeholder ?? '请选择'"
    @update:model-value="emit('change', typeof $event === 'string' ? $event : undefined)"
  />
  <div v-else-if="field.type === 'date-range' || field.type === 'datetime-range'" class="list-search-range">
    <el-select v-if="field.modes" :id="id" :aria-label="field.label + '字段'" class="list-search-mode"
      :model-value="range.mode ?? field.defaultMode" placeholder="选择时间字段"
      @update:model-value="updateRange({ mode: typeof $event === 'string' ? $event : undefined })">
      <el-option v-for="mode of field.modes" :key="String(mode.value)" :value="mode.value" :label="mode.label" />
    </el-select>
    <el-date-picker :id="field.modes ? id + '-from' : id" :aria-label="field.label + '起点'"
      :type="dateType" :value-format="dateFormat" :model-value="range.from ?? ''"
      :clearable="field.clearable !== false" placeholder="开始日期"
      @update:model-value="updateRange({ from: typeof $event === 'string' ? $event : undefined })" />
    <span aria-hidden="true">至</span>
    <el-date-picker :id="id + '-to'" :aria-label="field.label + '终点'"
      :type="dateType" :value-format="dateFormat" :model-value="range.to ?? ''"
      :clearable="field.clearable !== false" placeholder="结束日期"
      @update:model-value="updateRange({ to: typeof $event === 'string' ? $event : undefined })" />
  </div>
  <div v-else-if="field.type === 'number-range'" class="list-search-range">
    <el-input :id="id" :aria-label="field.label + '最小值'" inputmode="decimal"
      :model-value="range.from ?? ''" :clearable="field.clearable !== false" placeholder="最小值"
      @update:model-value="updateRange({ from: $event })" />
    <span aria-hidden="true">至</span>
    <el-input :id="id + '-to'" :aria-label="field.label + '最大值'" inputmode="decimal"
      :model-value="range.to ?? ''" :clearable="field.clearable !== false" placeholder="最大值"
      @update:model-value="updateRange({ to: $event })" />
  </div>
  <slot v-else :id="id" :value="value" :update="(value: SearchValue | undefined) => emit('change', value)">
    <el-input :id="id" :model-value="isScalar(value) ? String(value) : ''"
      :placeholder="field.placeholder" @update:model-value="emit('change', $event)" />
  </slot>
</template>
