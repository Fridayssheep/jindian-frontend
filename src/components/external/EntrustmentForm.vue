<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElButton, ElCascader, ElConfigProvider, ElDatePicker, ElInput, ElOption, ElSelect } from 'element-plus'
import { Calendar } from '@element-plus/icons-vue'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { useCascaderAreaData } from '@vant/area-data'
import ActionButton from '../../shared/components/ActionButton/ActionButton.vue'
import { tenderEntrustmentOptions } from '../../shared/config/tenderEntrustmentOptions'
import { buildEntrustmentInput, createDraft, customerSections } from '../../portals/external/intake'
import { formatExternalTime, type EntrustmentInviteContext, type ExternalEntrustmentInput } from '../../services/externalEntrustment'

const props = defineProps<{
  context: EntrustmentInviteContext
  submitInput: (input: ExternalEntrustmentInput) => Promise<string>
}>()
const formattedExpiry = formatExternalTime(props.context.expiresAt)
const form = reactive(createDraft())
const { details, qualifications, costs } = form
const sections = computed(() => customerSections(details))
let rowId = qualifications.length + costs.length
const newQualification = () => ({ id: ++rowId, name: '', level: '' })
const newCost = () => ({ id: ++rowId, scope: '', definition: '', amount: '' })

const regionOptions = useCascaderAreaData()
const projectRegion = ref<string[]>([])
const projectLocation = computed(() => {
  if (projectRegion.value.length !== 3) return ''
  let options = regionOptions
  const names: string[] = []
  for (const code of projectRegion.value) {
    const selected = options.find(item => item.value === code)
    if (!selected) return ''
    names.push(selected.text)
    options = selected.children ?? []
  }
  return names.join(' / ')
})
const submitError = ref(''), submitting = ref(false)
const selectProps = computed(() => ({
  disabled: submitting.value,
  filterable: true,
  clearable: true,
  valueOnClear: '',
  placeholder: '请选择',
  popperClass: 'intake-options-panel',
} as const))
const datePickerProps = computed(() => ({
  disabled: submitting.value,
  type: 'datetime',
  format: 'YYYY-MM-DD HH:mm',
  valueFormat: 'YYYY-MM-DDTHH:mm',
  timeFormat: 'HH:mm',
  prefixIcon: Calendar,
  placeholder: '请选择日期和时间',
  popperClass: 'intake-datetime-panel',
  placement: 'bottom-start',
  showNow: false,
  clearable: true,
  valueOnClear: '',
} as const))

async function submit() {
  if (submitting.value) return
  submitError.value = ''
  const result = buildEntrustmentInput(form, projectLocation.value)
  if ('error' in result) {
    submitError.value = result.error
    return
  }
  submitting.value = true
  try {
    submitError.value = await props.submitInput(result.input)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-config-provider :locale="zhCn">
    <form class="intake-card" @submit.prevent="submit">
      <div class="intake-department"><span>接收部门</span><strong>{{ context.departmentName }}</strong><small v-if="formattedExpiry">链接有效至 {{ formattedExpiry }}</small></div>
      <fieldset v-for="section in sections" :key="section.id" :disabled="submitting">
        <legend>{{ section.title }}<small v-if="section.id === 'tender' || section.id === 'charges'">时间按北京时间填写</small></legend>
        <div class="intake-fields">
          <template v-if="section.id === 'customer'">
            <label for="reporter-name" class="required-field">报备人姓名<el-input id="reporter-name" v-model="form.reporterName" required maxlength="80" autocomplete="name" /></label>
            <label for="reporter-phone" class="required-field">报备人电话<el-input id="reporter-phone" v-model="form.reporterPhone" required type="tel" inputmode="tel" maxlength="64" autocomplete="tel" /></label>
          </template>
          <template v-if="section.id === 'project'">
            <label for="project-name" class="required-field intake-full-row">项目名称<el-input id="project-name" v-model="form.declaredProjectName" required maxlength="300" /></label>
            <label for="project-location">项目所在地
              <el-cascader :disabled="submitting" id="project-location" :model-value="projectRegion" :options="regionOptions"
                :props="{ label: 'text', emitPath: true }" separator=" / " clearable
                aria-label="项目所在地" placeholder="请选择省、市、区县"
                popper-class="intake-region-dropdown"
                @change="projectRegion = Array.isArray($event) ? $event.map(String) : []" />
            </label>
            <label for="project-amount">项目标的额（万元）<el-input id="project-amount" v-model="form.projectAmount" inputmode="decimal" maxlength="17" /></label>
          </template>
          <template v-if="section.id === 'tender'">
            <label for="registration-url" class="intake-full-row">报名网址或说明<el-input id="registration-url" v-model="form.registrationUrl" maxlength="500" placeholder="可填写网址、平台名称或报名说明" /></label>
            <label for="registration-deadline">报名截止时间
              <el-date-picker id="registration-deadline" v-model="form.registrationDeadline" v-bind="datePickerProps" aria-label="报名截止时间" />
            </label>
            <label for="opening-deadline">开标时间
              <el-date-picker id="opening-deadline" v-model="form.openingDeadline" v-bind="datePickerProps" aria-label="开标时间" />
            </label>
          </template>
          <label v-if="section.id === 'owner'" for="owner-unit">业主单位名称<el-input id="owner-unit" v-model="form.ownerUnitName" maxlength="300" /></label>
          <label v-for="field in section.fields" :key="field.key" :for="field.key" :class="{ 'required-field': field.required }">
            {{ field.label }}
            <el-select v-if="field.options" :id="field.key" v-model="details[field.key]" v-bind="selectProps"
              :aria-label="field.label" :aria-required="field.required">
              <el-option v-for="option in field.options" :key="option" :value="option" :label="option" />
            </el-select>
            <el-date-picker v-else-if="field.kind === 'date'" :id="field.key" v-model="details[field.key]"
              v-bind="datePickerProps" :aria-label="field.label" />
            <el-input v-else :id="field.key" v-model="details[field.key]" :required="field.required"
              :inputmode="field.kind === 'money' ? 'decimal' : undefined"
              :maxlength="field.kind === 'money' ? 17 : field.maxLength ?? 300" />
          </label>
        </div>
      </fieldset>

      <fieldset :disabled="submitting">
        <legend>承揽资质<small>选填</small></legend>
        <div v-for="(row, index) in qualifications" :key="row.id" class="intake-repeat">
          <div class="intake-fields intake-qualification-fields">
            <label :for="'qualification-' + row.id">资质名称
              <el-select :id="'qualification-' + row.id" v-model="row.name" v-bind="selectProps" :aria-label="'资质名称' + (index + 1)">
                <el-option v-for="option in tenderEntrustmentOptions.qualification" :key="option" :value="option" :label="option" />
              </el-select>
            </label>
            <label :for="'qualification-level-' + row.id">资质等级
              <el-select :id="'qualification-level-' + row.id" v-model="row.level" v-bind="selectProps" :aria-label="'资质等级' + (index + 1)">
                <el-option v-for="option in tenderEntrustmentOptions.level" :key="option" :value="option" :label="option" />
              </el-select>
            </label>
          </div>
          <ActionButton v-if="qualifications.length > 1" type="danger" @click="qualifications.splice(index, 1)">删除资质</ActionButton>
        </div>
        <el-button @click="qualifications.push(newQualification())">添加承揽资质</el-button>
      </fieldset>

      <fieldset :disabled="submitting">
        <legend>工程造价（万元）<small>选填</small></legend>
        <div v-for="(row, index) in costs" :key="row.id" class="intake-repeat">
          <div class="intake-fields intake-cost-fields">
            <label :for="'cost-scope-' + row.id">工程范围
              <el-select :id="'cost-scope-' + row.id" v-model="row.scope" v-bind="selectProps" :aria-label="'工程范围' + (index + 1)">
                <el-option v-for="option in tenderEntrustmentOptions.scope" :key="option" :value="option" :label="option" />
              </el-select>
            </label>
            <label :for="'cost-definition-' + row.id">造价定义
              <el-select :id="'cost-definition-' + row.id" v-model="row.definition" v-bind="selectProps" :aria-label="'造价定义' + (index + 1)">
                <el-option v-for="option in tenderEntrustmentOptions.definition" :key="option" :value="option" :label="option" />
              </el-select>
            </label>
            <label :for="'cost-amount-' + row.id">造价金额<el-input :id="'cost-amount-' + row.id" v-model="row.amount" :aria-label="'造价金额' + (index + 1)" inputmode="decimal" maxlength="17" /></label>
          </div>
          <ActionButton v-if="costs.length > 1" type="danger" @click="costs.splice(index, 1)">删除造价</ActionButton>
        </div>
        <el-button @click="costs.push(newCost())">添加工程造价</el-button>
      </fieldset>
      <p v-if="submitError" class="intake-alert" role="alert">{{ submitError }}</p>
      <div class="intake-actions">
        <el-button class="intake-submit" type="primary" native-type="submit" :loading="submitting" :disabled="submitting">{{ submitting ? '正在提交…' : '提交委托' }}</el-button>
        <p class="intake-note">联系信息仅用于本次投标委托联系。提交后请以页面回执为准。</p>
      </div>
    </form>
  </el-config-provider>
</template>
