<script setup lang="ts">
import { computed, onBeforeUnmount, provide, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useBusinessDocumentLinks } from '../../../composable/documents/useBusinessDocumentLinks'
import { businessDocumentUploadContext, registerBusinessDocumentUploadHandler } from '../../../services/documents/businessDocumentUploadCoordinator'
import type { BusinessDocumentAdapter } from '../../../types/documents/DocumentCenterTypes'

const props = withDefaults(defineProps<{
  adapter: BusinessDocumentAdapter
  scopeKey?: string
  enabled?: boolean
}>(), { enabled: true, scopeKey: '' })

const enabled = computed(() => props.enabled)
const scopeKey = computed(() => props.scopeKey)
const { requestUpload, activity } = useBusinessDocumentLinks(props.adapter, scopeKey, enabled)
provide(businessDocumentUploadContext, { scope: computed(() => enabled.value ? scopeKey.value : undefined), activity })
let unregister: (() => void) | undefined

onMounted(() => {
  unregister = registerBusinessDocumentUploadHandler(async request => {
    const result = await requestUpload(request)
    if (result && !request.replaceAttachmentId) ElMessage.success(request.businessType === 'TASK_DELIVERABLE' ? '上传成功，已关联到本次成果。' : '上传成功，已关联到当前单据。')
    return result
  })
})
onBeforeUnmount(() => unregister?.())
</script>

<template>
  <slot />
  <span v-if="enabled" class="business-upload-host" data-testid="business-upload-host" hidden />
</template>
