<script setup lang="ts">
import { ArrowDown, Close } from '@element-plus/icons-vue'
import { computed, ref } from 'vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { generatedEntrustmentName } from '../../services/internalEntrustmentMapping'
import type { Entrustment } from '../../types'
import type { Field } from '../../config/entrustment'
type RegionOption = { label: string; value: string; children?: RegionOption[] }
const props=withDefaults(defineProps<{ fields:Field[]; model:Entrustment; columns?:number; displayValues?:Partial<Record<keyof Entrustment,string>>; regionOptions?:RegionOption[]; regionSelection?:string[]; requiredFields?:ReadonlySet<keyof Entrustment>; errors?:Readonly<Record<string,string>>; canLinkProject?:boolean }>(), {canLinkProject:true})
const emit=defineEmits<{project:[];projectNameChange:[value:string];regionChange:[value:string[]];unlinkProject:[];picker:[key:keyof Entrustment];pickerClear:[key:keyof Entrustment]} >()
function activatePicker(event: MouseEvent, key: keyof Entrustment): void {
  if (event.target instanceof Element && event.target.closest('button')) return
  emit('picker', key)
}
const editingName = ref<string | null>(null)
const displayedName = computed({
  get() {
    const { entrustmentName, projectName, location, client } = props.model
    return editingName.value ?? (entrustmentName.trim() || generatedEntrustmentName(projectName, location, client))
  },
  set(value: string) {
    editingName.value = value
    props.model.entrustmentName = value
  },
})
function fieldDisplayValue(key: keyof Entrustment): string {
  const value = props.displayValues?.[key] ?? props.model[key]
  if (value === null || value === undefined || value === '') return ''
  if (Array.isArray(value)) return value.join('、')
  if (typeof value === 'boolean') return value ? '是' : '否'
  return String(value)
}
type NullableBooleanKey = 'registrationFeeRequired' | 'directorFree'
function booleanChoice(key: NullableBooleanKey): string {
  const value = props.model[key]
  return value == null ? 'unset' : value ? 'yes' : 'no'
}
function setBooleanChoice(key: NullableBooleanKey, choice: string): void {
  props.model[key] = choice !== 'yes' && choice !== 'no' ? null : choice === 'yes'
}
</script>
<template>
<div class="entrust-fields" :style="{'--columns':columns||4}">
<!-- 必填星号由表单项显示，错误由委托提交校验提供。 -->
<el-form-item v-for="field in fields" :key="field.key" :label="field.label" :required="requiredFields?.has(field.key)" :error="errors?.[field.key]" :style="{'grid-column':'span '+(field.span||1)}">
<el-select v-if="field.type==='select'" v-model="(model[field.key] as string)" filterable clearable :aria-label="field.label"><el-option v-for="option in field.options" :key="typeof option==='string'?option:option.value" :label="typeof option==='string'?option:option.label" :value="typeof option==='string'?option:option.value" :disabled="typeof option==='string'?false:option.disabled??false"/></el-select>
<el-input v-else-if="field.type==='picker'" :model-value="displayValues?.[field.key] || ''" class="directory-picker-input" readonly :placeholder="field.pickerPlaceholder || '点击选择'" :aria-label="field.label" aria-haspopup="dialog" @click="activatePicker($event, field.key)" @keydown.enter.stop.prevent="emit('picker', field.key)" @keydown.space.stop.prevent="emit('picker', field.key)"><template #suffix><ActionButton v-if="fieldDisplayValue(field.key)" :icon="Close" icon-only :aria-label="`清空${field.label}`" @click.stop="emit('pickerClear', field.key)" @keydown.stop /><el-icon><ArrowDown /></el-icon></template></el-input>
<div v-else-if="field.type==='display'" class="readonly-field" :class="{'is-empty':!fieldDisplayValue(field.key)}" :aria-label="field.label" :title="fieldDisplayValue(field.key)">{{ fieldDisplayValue(field.key) || '—' }}</div>
<el-date-picker v-else-if="field.type==='date'" v-model="(model[field.key] as string)" type="datetime" clearable value-format="YYYY-MM-DD HH:mm" format="YYYY-MM-DD HH:mm" :disabled="field.readonly" :aria-label="field.label"/>
<el-input-number v-else-if="field.type==='money'" v-model="(model[field.key] as number|null)" :min="0" :precision="field.key==='targetAmount'?4:2" :step="field.key==='targetAmount'?0.0001:0.01" :controls="false" :disabled="field.readonly" :aria-label="field.label"/>
<el-select v-else-if="field.type==='boolean' && (field.key==='registrationFeeRequired' || field.key==='directorFree')" :model-value="booleanChoice(field.key)" clearable :disabled="field.readonly" :aria-label="field.label" @update:model-value="setBooleanChoice(field.key,$event)"><el-option label="未选择" value="unset"/><el-option label="是" value="yes"/><el-option label="否" value="no"/></el-select>
<el-radio-group v-else-if="field.type==='boolean'" v-model="(model[field.key] as boolean)" :aria-label="field.label"><el-radio :value="true">是</el-radio><el-radio :value="false">否</el-radio></el-radio-group>
<el-input v-else-if="field.type==='area'" v-model="model[field.key]" clearable :aria-label="field.label" placeholder="请输入项目所在地" />
<template v-else-if="field.type==='region'">
  <el-input v-if="field.readonly" :model-value="String(model[field.key] || '')" readonly class="is-readonly" :aria-label="field.label"><template #suffix><ActionButton v-if="model[field.key]" :icon="Close" icon-only aria-label="清空项目所在地" @click="emit('regionChange', [])" /></template></el-input>
  <el-cascader v-else :model-value="regionSelection || []" :options="regionOptions || []" :props="{emitPath:true}" clearable aria-label="请选择省、市、区" data-testid="project-location-cascader" placeholder="请选择省、市、区" style="width:100%" @change="emit('regionChange', Array.isArray($event) ? $event.map(String) : [])" />
  <p v-if="!field.readonly && model[field.key] && (regionSelection || []).length !== 3" class="region-legacy-note">原所在地：{{ model[field.key] }}。<ActionButton :icon="Close" icon-only aria-label="清空项目所在地" @click="emit('regionChange', [])" /></p>
</template>
<div v-else-if="field.type==='project'" class="project-entry button-layout">
  <el-input :model-value="model.projectName" :aria-label="field.label" :placeholder="field.placeholder" clearable @update:model-value="emit('projectNameChange', $event)" />
  <el-button v-if="canLinkProject" @click="emit('project')">关联项目</el-button>
  <el-button v-if="model.projectId" @click="emit('unlinkProject')">解除</el-button>
</div>
<el-input v-else-if="field.key === 'entrustmentName'" v-model="displayedName" clearable :aria-label="field.label" aria-description="可选填，清空后自动生成" @blur="editingName = null" @clear="editingName = null" />
<el-input v-else-if="field.readonly && displayValues?.[field.key] !== undefined" :model-value="displayValues[field.key]" readonly :class="{'is-readonly':true}" :aria-label="field.label"/>
<el-input v-else v-model="(model[field.key] as string)" clearable :type="field.type==='textarea'?'textarea':'text'" :autosize="field.type==='textarea'?{minRows:2}:undefined" :readonly="field.readonly" :class="{'is-readonly':field.readonly}" :aria-label="field.label" :placeholder="field.placeholder"/>
</el-form-item>
</div>
</template>

<style scoped lang="scss" src="./EntrustmentFields.scss"></style>
