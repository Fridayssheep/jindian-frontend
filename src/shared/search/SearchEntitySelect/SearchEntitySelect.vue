<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useQuery } from 'vue-query'
import ActionButton from '../../components/ActionButton/ActionButton.vue'
import { withCallableQueryActions } from '../../query/withCallableQueryActions'
import { selectedValues, type SearchField, type SearchOption, type SearchScalar, type SearchValue } from '../types'

const props = defineProps<{
  field: Extract<SearchField, { type: 'entity' }>
  id: string
  value?: SearchValue
  applied?: SearchValue
}>()
const emit = defineEmits<{
  change: [value: SearchValue | undefined]
  labels: [options: SearchOption[]]
}>()

const opened = ref(false)
const keyword = ref('')
const input = ref('')
const page = ref(1)
const waiting = computed(() => input.value !== keyword.value)
let debounce: ReturnType<typeof setTimeout> | undefined
const source = computed(() => props.field.source)
const pageSize = computed(() => source.value.pageSize ?? 20)
const selected = computed(() => selectedValues(props.value))
const modelValue = computed(() => props.field.multiple ? selected.value : selected.value[0])
const ids = computed(() => [...new Set([...selectedValues(props.applied), ...selectedValues(props.value)])].sort())
const browseKey = computed(() => ['list-search-options', props.id, source.value.scopeKey, keyword.value, page.value, pageSize.value] as const)
const labelKey = computed(() => ['list-search-labels', props.id, source.value.scopeKey, ids.value] as const)
const browse = withCallableQueryActions(useQuery({
  queryKey: browseKey,
  queryFn: ({ queryKey: [, , , keyword, page, pageSize], signal }) =>
    source.value.load({ keyword, page, pageSize, signal }),
  enabled: computed(() => opened.value && !waiting.value),
  retry: false,
}))
const labels = withCallableQueryActions(useQuery({
  queryKey: labelKey,
  queryFn: ({ queryKey: [, , , values], signal }) => source.value.resolve(values, signal),
  enabled: computed(() => ids.value.length > 0),
  retry: false,
}))
const choices = computed(() => {
  const options = new Map<SearchScalar, SearchOption>()
  for (const id of selected.value) options.set(id, { value: id, label: `名称待确认（${id}）` })
  for (const option of labels.data.value ?? []) {
    if (selected.value.includes(option.value)) options.set(option.value, option)
  }
  if (!waiting.value) {
    for (const option of browse.data.value?.items ?? []) options.set(option.value, option)
  }
  return [...options.values()]
})
const lastPage = computed(() => Math.max(1, Math.ceil((browse.data.value?.total ?? 0) / pageSize.value)))
const browseFailed = computed(() => !waiting.value && !browse.isFetching.value && browse.isError.value)

watch([browse.data, labels.data, waiting], () => {
  emit('labels', [...(labels.data.value ?? []), ...(waiting.value ? [] : browse.data.value?.items ?? [])])
}, { immediate: true })
onScopeDispose(() => clearTimeout(debounce))

function queueKeyword(value: string) {
  clearTimeout(debounce)
  input.value = value.trim()
  if (waiting.value) {
    debounce = setTimeout(() => {
      page.value = 1
      keyword.value = input.value
    }, 250)
  }
}

function changeVisibility(value: boolean) {
  opened.value = value
  if (!value) {
    clearTimeout(debounce)
    input.value = ''
    keyword.value = ''
    page.value = 1
  }
}
</script>

<template>
  <el-select
    :id="id"
    :aria-label="field.label"
    popper-class="list-search-choice-popper"
    :model-value="modelValue"
    :multiple="field.multiple"
    :multiple-limit="field.maxSelections"
    :clearable="field.clearable !== false"
    :placeholder="field.placeholder ?? '输入名称搜索'"
    :loading="waiting || browse.isFetching.value || labels.isFetching.value"
    loading-text="正在加载选项…"
    :no-data-text="browseFailed ? '选项读取失败，请重试' : '未找到符合条件的选项'"
    filterable
    collapse-tags
    collapse-tags-tooltip
    :filter-method="queueKeyword"
    @visible-change="changeVisibility"
    @update:model-value="emit('change', $event)"
  >
    <el-option v-for="option of choices" :key="String(option.value)" :value="option.value" :label="option.label">
      <span>{{ option.label }}</span>
      <span v-if="option.detail" class="jd-list-secondary"> · {{ option.detail }}</span>
    </el-option>
    <template v-if="browseFailed || labels.isError.value || page > 1 || lastPage > 1" #footer>
      <div class="search-option-actions" @mousedown.prevent>
        <ActionButton v-if="browseFailed" @click="browse.refetch()">重试搜索</ActionButton>
        <ActionButton v-if="labels.isError.value" @click="labels.refetch()">重试读取已选名称</ActionButton>
        <template v-if="!waiting && (page > 1 || lastPage > 1)">
          <ActionButton aria-label="选项上一页" :disabled="page <= 1 || browse.isFetching.value" @click="page--">上一页</ActionButton>
          <span>第 {{ page }} 页</span>
          <ActionButton aria-label="选项下一页" :disabled="page >= lastPage || browse.isFetching.value" @click="page++">下一页</ActionButton>
        </template>
      </div>
    </template>
  </el-select>
</template>

<style scoped lang="scss" src="./SearchEntitySelect.scss"></style>
