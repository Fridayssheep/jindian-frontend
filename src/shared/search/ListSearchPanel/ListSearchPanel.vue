<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import ActionButton from '../../components/ActionButton/ActionButton.vue'
import SearchFieldControl from '../SearchFieldControl/SearchFieldControl.vue'
import { booleanOptions, isRange, selectedValues, type SearchField, type SearchOption, type SearchValue, type SearchValues } from '../types'

const props = defineProps<{
  namespace: string
  label?: string
  fields: readonly SearchField[]
  draft: SearchValues
  applied: SearchValues
  errors: Record<string, string>
  loading?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{
  edit: [key: string, value: SearchValue | undefined]
  query: []
  reset: []
  clear: [key: string]
}>()
const expanded = ref(false)
const fields = computed(() => [...props.fields].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)))
const groups = computed(() => {
  const common = fields.value.filter(field => !field.advanced)
  const advanced = fields.value.filter(field => field.advanced)
  return [
    { key: 'common', fields: common },
    ...(advanced.length ? [{ key: 'advanced', fields: advanced }] : []),
  ]
})
const advancedId = computed(() => props.namespace + '-advanced-fields')
const labels = reactive<Record<string, SearchOption[]>>({})

watch(() => fields.value.flatMap(field => field.type === 'entity' ? [field.source.scopeKey] : []), (current, previous) => {
  if (JSON.stringify(current) !== JSON.stringify(previous)) {
    for (const key of Object.keys(labels)) delete labels[key]
  }
}, { flush: 'sync' })
watch(() => props.errors, errors => {
  if (fields.value.some(field => field.advanced && errors[field.key])) expanded.value = true
})

function updateLabels(key: string, options: SearchOption[]) {
  const known = new Map((labels[key] ?? []).map(option => [option.value, option]))
  for (const option of options) known.set(option.value, option)
  // 只保留正在编辑或已生效的候选名称。
  const selected = [...selectedValues(props.draft[key]), ...selectedValues(props.applied[key])]
  labels[key] = selected.flatMap(id => {
    const option = known.get(id)
    return option ? [option] : []
  })
}

function displayValue(field: SearchField, value: SearchValue): string {
  if (field.format) return field.format(value)
  if (isRange(value)) {
    const mode = (field.type === 'date-range' || field.type === 'datetime-range')
      ? field.modes?.find(option => option.value === value.mode)?.label : undefined
    const boundary = value.from !== undefined && value.to !== undefined
      ? `${value.from} 至 ${value.to}`
      : value.from !== undefined ? `${value.from} 起` : `截至 ${value.to}`
    return mode ? `${mode} ${boundary}` : boundary
  }
  const options = field.type === 'entity' ? labels[field.key]
    : field.type === 'boolean' ? field.options ?? booleanOptions : field.type === 'select' ? field.options : undefined
  return selectedValues(value).map(item => options?.find(option => option.value === item)?.label ??
    (field.type === 'entity' ? `名称待确认（${item}）` : String(item))).join('、')
}

const chips = computed(() => fields.value.flatMap(field => {
  const value = props.applied[field.key]
  return value === undefined ? [] : [{ key: field.key, label: field.label, text: displayValue(field, value) }]
}))
</script>

<template>
  <section class="list-search-panel" :aria-label="label ?? '列表筛选'">
    <form class="list-search-form" :aria-busy="loading" @submit.prevent="!disabled && emit('query')">
      <div v-for="group of groups" v-show="group.key === 'common' || expanded" :key="group.key"
        :id="group.key === 'advanced' ? advancedId : undefined" class="list-search-row"
        :class="{ 'list-search-row--advanced': group.key === 'advanced' }"
      >
        <div v-for="field of group.fields" :key="field.key" class="list-search-field"
          :class="{ 'list-search-field--range': field.type.endsWith('-range'), 'list-search-field--with-mode': 'modes' in field && field.modes }"
        >
          <label :for="namespace + '-' + field.key">{{ field.label }}</label>
          <SearchFieldControl :id="namespace + '-' + field.key" :field="field" :value="draft[field.key]"
            :applied="applied[field.key]" @change="emit('edit', field.key, $event)"
            @labels="updateLabels(field.key, $event)" @enter="!disabled && emit('query')"
          >
            <template v-if="$slots[`field-${field.key}`]" #default="control">
              <slot :name="`field-${field.key}`" v-bind="{ ...control, field, error: errors[field.key] }" />
            </template>
          </SearchFieldControl>
          <span v-if="errors[field.key]" class="list-search-error" role="alert">{{ errors[field.key] }}</span>
        </div>
        <template v-if="group.key === 'common'">
          <div class="list-search-actions button-group">
            <el-button type="primary" native-type="submit" :disabled="disabled">查询</el-button>
            <el-button :disabled="disabled" @click="emit('reset')">重置</el-button>
            <el-button v-if="groups.length > 1" class="list-search-more-toggle"
              :aria-expanded="expanded" :aria-controls="advancedId" @click="expanded = !expanded">
              {{ expanded ? '收起' : '更多筛选' }}
            </el-button>
          </div>
          <div v-if="$slots.actions" class="list-search-business button-group"><slot name="actions" /></div>
        </template>
      </div>
    </form>
    <div v-if="chips.length" class="list-search-applied" aria-label="已生效的筛选条件">
      <span>已生效</span>
      <el-tag v-for="chip of chips" :key="chip.key" type="info" effect="plain">
        {{ chip.label }}：{{ chip.text }}
        <ActionButton class="list-search-chip-close" :icon="Close" icon-only :aria-label="`清除${chip.label}`"
          @click="emit('clear', chip.key)" />
      </el-tag>
      <ActionButton @click="emit('reset')">清除全部</ActionButton>
    </div>
  </section>
</template>

<style scoped lang="scss" src="./ListSearchPanel.scss"></style>
