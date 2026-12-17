<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { dictionaryQueryOptions, referenceQueryKeys } from '../../services/referenceQueryPolicy'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { computed, reactive, ref } from 'vue'
import { useCascaderAreaData } from '@vant/area-data'
import { useQuery } from 'vue-query'
import { withCallableQueryActions } from '../../../../shared/query/withCallableQueryActions'
import { useFormSubmitValidation } from '../../../../shared/composable/useFormSubmitValidation'
import { useRouter } from 'vue-router'
import { createInternalFoundationProject } from '../../services/foundation/projects'
import { getInternalTenderDictionaries, type InternalTenderDictionaryItem } from '../../services/tender/entrustments'
import { hasInternalSession, hasWorkspaceAction, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const router = useRouter()
const form = reactive({ standardName: '', projectType: '', engineeringType: '' })
const regionOptions = useCascaderAreaData()
const locationRegion = ref<string[]>([])
const projectLocation = computed(() => {
  if (locationRegion.value.length !== 3) return ''
  let options = regionOptions
  const names: string[] = []
  for (const code of locationRegion.value) {
    const option = options.find(item => item.value === code)
    if (!option) return ''
    names.push(option.text)
    options = option.children || []
  }
  return names.join(' / ')
})
const { formRoot, fieldErrors, validate } = useFormSubmitValidation(() => ({
  standardName: form.standardName.trim() ? '' : '请输入项目标准名称。',
  projectLocation: projectLocation.value ? '' : '请选择项目所在地的省、市、区。',
  projectType: form.projectType.trim() ? '' : '请选择业务大类。',
}))
const saving = ref(false)
const error = ref('')
const created = ref<{ projectId: string; projectCode: string } | null>(null)
const canCreate = computed(() => hasWorkspaceAction('CREATE_PROJECT'))
const projectTypesQuery = withCallableQueryActions(useQuery({
  queryKey: computed(() => referenceQueryKeys.tenderDictionary('BUSINESS_CATEGORY', internalAuthorizationKey())),
  queryFn: () => getInternalTenderDictionaries('BUSINESS_CATEGORY'),
  enabled: computed(() => hasInternalSession.value && canCreate.value),
  ...dictionaryQueryOptions,
}))
const engineeringTypesQuery = withCallableQueryActions(useQuery({
  queryKey: computed(() => referenceQueryKeys.tenderDictionary('ENGINEERING_TYPE', internalAuthorizationKey())),
  queryFn: () => getInternalTenderDictionaries('ENGINEERING_TYPE'),
  enabled: computed(() => hasInternalSession.value && canCreate.value),
  ...dictionaryQueryOptions,
}))

async function submit() {
  if (saving.value) return
  error.value = ''
  if (!await validate() || saving.value) return
  if (projectTypesQuery.isFetching.value || projectTypesQuery.error.value || !projectTypesQuery.data.value) {
    error.value = '业务大类目录尚未读取成功，请重新加载后选择。'
    return
  }
  if (!projectTypesQuery.data.value.some((item: InternalTenderDictionaryItem) => item.itemName === form.projectType && item.status === 'ACTIVE')) {
    form.projectType = ''
    error.value = '请选择当前有效的业务大类。'
    return
  }
  if (form.engineeringType.trim() && (engineeringTypesQuery.isFetching.value || engineeringTypesQuery.error.value)) {
    error.value = '工程类别目录尚未读取成功，请重新加载后选择；也可以先留空。'
    return
  }
  const engineeringType = form.engineeringType.trim()
  if (engineeringType && !engineeringTypesQuery.data.value?.some((item: InternalTenderDictionaryItem) => item.itemName === engineeringType && item.status === 'ACTIVE')) {
    form.engineeringType = ''
    error.value = '请选择当前有效的工程类别。'
    return
  }
  saving.value = true
  try {
    const result = await createInternalFoundationProject({
      standardName: form.standardName.trim(),
      projectLocation: projectLocation.value,
      projectType: form.projectType.trim(),
      engineeringTypeCode: engineeringTypesQuery.data.value?.find((item: InternalTenderDictionaryItem) => item.itemName === engineeringType)?.itemCode || null,
    })
    created.value = { projectId: result.projectId, projectCode: result.projectCode }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '项目创建失败，请稍后重试。'
  } finally { saving.value = false }
}
</script>

<template>
  <main class="project-create-page">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <section v-else-if="!hasInternalSession" class="panel project-create-state"><el-result icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '登录后才能维护公共项目。'" /></section>
    <section v-else-if="!canCreate" class="panel project-create-state"><el-result icon="warning" title="当前账号没有项目库维护权限" sub-title="公共项目新建仅允许项目库管理员操作。" /></section>
    <section v-else ref="formRoot" class="panel project-create-panel">
      <header><div><p>项目管理 / 公共项目</p><h1>新建公共项目</h1></div></header>
      <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon />
      <el-alert v-if="created" type="success" title="公共项目创建成功" :description="`项目编号：${created.projectCode}`" :closable="false" show-icon />
      <el-form v-if="!created" label-position="top" @submit.prevent="submit">
        <el-form-item label="项目标准名称" required :error="fieldErrors.standardName"><el-input v-model="form.standardName" maxlength="200" /></el-form-item>
        <el-form-item label="项目所在地" required :error="fieldErrors.projectLocation">
          <el-cascader :model-value="locationRegion" :options="regionOptions" :props="{ label: 'text', emitPath: true }" clearable aria-label="请选择省、市、区" placeholder="请选择省、市、区" style="width:100%" @change="locationRegion = Array.isArray($event) ? $event.map(String) : []" />
        </el-form-item>
        <el-form-item label="业务大类" required :error="fieldErrors.projectType"><el-select v-model="form.projectType" placeholder="选择业务大类" :loading="projectTypesQuery.isFetching.value" style="width:100%"><el-option v-for="item in projectTypesQuery.data.value || []" :key="item.itemCode" :label="item.itemName" :value="item.itemName" /></el-select></el-form-item>
        <el-alert v-if="projectTypesQuery.error.value" type="error" title="业务大类加载失败。" :closable="false" show-icon />
        <el-alert v-else-if="!projectTypesQuery.isFetching.value && !projectTypesQuery.data.value?.length" type="warning" title="当前尚未配置可选业务大类。" :closable="false" show-icon />
        <ActionButton v-if="projectTypesQuery.error.value"   @click="projectTypesQuery.refetch()">重新加载业务大类</ActionButton>
        <el-form-item label="工程类别（选填）"><el-select v-model="form.engineeringType" clearable placeholder="选择工程类别" :loading="engineeringTypesQuery.isFetching.value" style="width:100%"><el-option v-for="item in engineeringTypesQuery.data.value || []" :key="item.itemCode" :label="item.itemName" :value="item.itemName" /></el-select></el-form-item>
        <el-alert v-if="engineeringTypesQuery.error.value" type="warning" title="工程类别加载失败，可先留空创建项目。" :closable="false" show-icon />
        <ActionButton v-if="engineeringTypesQuery.error.value"   @click="engineeringTypesQuery.refetch()">重新加载工程类别</ActionButton>
        <div class="project-create-actions button-group"><el-button @click="router.push('/projects')">取消</el-button><el-button type="primary" :loading="saving" @click="submit">创建项目</el-button></div>
      </el-form>
    </section>
  </main>
</template>

<style scoped lang="scss" src="./ProjectCreatePage.scss"></style>
