<script setup lang="ts">
import FinanceFormReadiness from './FinanceFormReadiness/FinanceFormReadiness.vue'
withDefaults(defineProps<{ busy?: boolean; showCancel?: boolean; showSave?: boolean; showSubmit?: boolean; saveDisabled?: boolean; submitDisabled?: boolean; saveLabel?: string; submitLabel?: string; missingItems?: readonly string[] }>(), {
  showCancel: true, showSave: true, showSubmit: true, saveLabel: '保存草稿', submitLabel: '提交登记',
})
const emit = defineEmits<{ cancel: []; save: []; submit: [] }>()
</script>
<template>
  <div class="finance-registration-actions" data-testid="shared-finance-registration-actions">
    <FinanceFormReadiness v-if="showSubmit && submitDisabled && missingItems?.length" :items="missingItems" :action-label="submitLabel" />
    <div class="finance-registration-actions__buttons button-group">
      <el-button v-if="showCancel" :disabled="busy" @click="emit('cancel')">取消</el-button>
      <el-button v-if="showSave" :loading="busy" :disabled="busy || saveDisabled" @click="emit('save')">{{ saveLabel }}</el-button>
      <el-button v-if="showSubmit" type="primary" :loading="busy" :disabled="busy || submitDisabled" @click="emit('submit')">{{ submitLabel }}</el-button>
    </div>
  </div>
</template>
<style scoped lang="scss" src="./FinanceRegistrationActions.scss"></style>
