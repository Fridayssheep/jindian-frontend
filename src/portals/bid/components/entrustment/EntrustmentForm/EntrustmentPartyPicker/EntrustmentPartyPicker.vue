<script setup lang="ts">
import ActionButton from '../../../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, ref, toRef, watchEffect } from 'vue'
import DirectoryPickerDialog from '../../../../../../shared/components/DirectoryPickerDialog/DirectoryPickerDialog.vue'
import { CONTACT_DETAIL_MAX_LENGTH } from '../../../../../../shared/contactDetail'
import type { Entrustment } from '../../../../types'
import { useEntrustmentPartyPicker, type PartySelection } from './useEntrustmentPartyPicker'
import './EntrustmentPartyPicker.scss'

const props = defineProps<{ form: Entrustment; taskDetailsOnly?: boolean }>()
const emit = defineEmits<{ apply: [selection: PartySelection] }>()
const {
  visible, kind, state, label, title, items, selected, contacts, contactSelectionEnabled, loading, saving, queryError, duplicateName,
  isOwnerDirectory, ownerViewLabel, ownerView, directoryPage, directoryPageSize, directoryTotal, searchDisabled, searchDirectory, resetDirectorySearch, refresh, rememberSelectedOwner,
  managementHref, confirmText, confirmDisabled, open, select, selectContact, create, back,
  startContact, editOwnerName, editOwnerSnapshot, confirm, formRoot, fieldErrors,
} = useEntrustmentPartyPicker(toRef(props, 'form'), selection => emit('apply', selection), () => Boolean(props.taskDetailsOnly))
const canCreate = computed(() => isOwnerDirectory.value || (kind.value === 'CUSTOMER' && !props.taskDetailsOnly))
const emptyText = computed(() => {
  if (kind.value === 'AGENT') return '未找到匹配的品牌公司。如需新增或更名，请联系系统管理员。'
  return canCreate.value ? `没有匹配的${label.value}，可在下方新增` : `没有匹配的${label.value}，请通过管理资料核对`
})
const dialog = ref<InstanceType<typeof DirectoryPickerDialog>>()
const directorySaveLabel = computed(() => kind.value === 'TENDER_AGENT' ? '保存到公共目录' : '同时保存到公共业主目录，加入本部门常用')
watchEffect(() => { formRoot.value = dialog.value?.contentRoot || null })
defineExpose({ open })
</script>

<template>
  <DirectoryPickerDialog ref="dialog" v-model="visible" v-model:keyword="state.keyword" :title="title" :items="items" :selection-error="fieldErrors.selectionId"
    :selected-id="state.selectedId" :mode="state.mode" :loading="loading" :busy="saving" :error="queryError"
    :notice="state.notice" :can-create="canCreate"
    :create-text="isOwnerDirectory ? `填写新的本次${ownerViewLabel}信息` : '新建客户'"
    :management-href="managementHref" :confirm-text="confirmText" :confirm-disabled="confirmDisabled"
    :empty-text="emptyText"
    @select="select" @create="create" @back="back" @confirm="confirm" @refresh="refresh">
    <template #search-controls>
      <template v-if="kind !== 'CUSTOMER'">
        <div class="entrustment-party-picker__search-controls">
          <el-select v-if="isOwnerDirectory" v-model="ownerView" :aria-label="`${ownerViewLabel}查询范围`" @change="resetDirectorySearch">
            <el-option label="本部门常用" value="COMMON" />
            <el-option label="公共目录" value="PUBLIC" />
          </el-select>
          <span v-else>品牌公司目录</span>
          <el-button :disabled="searchDisabled" @click="searchDirectory">查询{{ ownerViewLabel }}</el-button>
        </div>
        <p v-if="kind === 'AGENT' && items.length && !selected" class="entrustment-party-picker__hint">请从列表选择品牌公司作为承揽方。</p>
        <p v-if="isOwnerDirectory && ownerView === 'PUBLIC'" class="entrustment-party-picker__hint">请输入关键词并查询公共目录，浏览不自动加入常用。</p>
      </template>
    </template>
    <template #pagination><el-pagination v-if="kind !== 'CUSTOMER'" v-model:current-page="directoryPage" :page-size="directoryPageSize" :total="directoryTotal" layout="total, prev, pager, next" /></template>
    <template #selection>
      <el-form v-if="selected || isOwnerDirectory" class="entrustment-party-picker__selection" label-position="top" :disabled="saving || loading">
        <ActionButton v-if="isOwnerDirectory && selected && !taskDetailsOnly" type="primary" @click="rememberSelectedOwner">加入本部门常用</ActionButton>
        <p v-if="selected" class="entrustment-party-picker__selected">已选择：{{ selected.name }}</p>
        <template v-if="selected && contactSelectionEnabled">
          <template v-if="!state.contactMode">
            <el-form-item label="联系人" :error="fieldErrors.contactId" data-validation-field="contactId">
              <el-select :model-value="state.contactId" clearable placeholder="选择联系人（选填）" @change="selectContact">
                <el-option v-for="contact in contacts" :key="contact.id" :value="contact.id" :label="`${contact.name}（${contact.phone || contact.email || '未登记联系方式'}）`" />
              </el-select>
            </el-form-item>
            <ActionButton v-if="!taskDetailsOnly" type="primary" @click="startContact">新增联系人</ActionButton>
          </template>
          <template v-else>
            <div class="entrustment-party-picker__fields">
              <el-form-item label="联系人" :error="fieldErrors.contact" data-validation-field="contact"><el-input v-model="state.contactDraft.name" maxlength="100" aria-label="新增联系人姓名" /></el-form-item>
              <el-form-item label="联系方式" :error="fieldErrors.phone" data-validation-field="phone"><el-input v-model="state.contactDraft.phone" :maxlength="CONTACT_DETAIL_MAX_LENGTH" placeholder="可填写座机、分机或国际号码" aria-label="新增联系人联系方式" /></el-form-item>
            </div>
          </template>
        </template>
        <template v-if="isOwnerDirectory">
          <p class="entrustment-party-picker__hint">本次使用的信息可调整，不会修改已有目录资料。</p>
          <div class="entrustment-party-picker__fields">
            <el-form-item :label="`${label}名称`" :error="fieldErrors.name" data-validation-field="name"><el-input v-model="state.ownerDraft.name" maxlength="200" @input="editOwnerName" /></el-form-item>
            <template v-if="!state.contactMode">
              <el-form-item label="本次联系人" :error="fieldErrors.contact" data-validation-field="contact"><el-input v-model="state.ownerDraft.contact" maxlength="100" @input="editOwnerSnapshot" /></el-form-item>
              <el-form-item label="本次联系方式" :error="fieldErrors.phone" data-validation-field="phone"><el-input v-model="state.ownerDraft.phone" :maxlength="CONTACT_DETAIL_MAX_LENGTH" @input="editOwnerSnapshot" /></el-form-item>
            </template>
          </div>
          <el-checkbox v-if="!taskDetailsOnly" v-model="state.saveToDirectory">{{ directorySaveLabel }}</el-checkbox>
        </template>
      </el-form>
    </template>
    <template #create>
      <el-form label-position="top" :disabled="saving" class="entrustment-party-picker__create">
        <el-form-item :label="`${label}名称`" :error="fieldErrors.name" data-validation-field="name"><el-input v-model="state.createDraft.name" maxlength="200" /></el-form-item>
        <p v-if="duplicateName" class="entrustment-party-picker__hint">目录中存在同名记录，请核对后决定是否新建；同名资料不会自动合并。</p>
        <div class="entrustment-party-picker__fields">
          <el-form-item label="联系人" :error="fieldErrors.contact" data-validation-field="contact"><el-input v-model="state.createDraft.contact" maxlength="100" /></el-form-item>
          <el-form-item label="联系方式" :error="fieldErrors.phone" data-validation-field="phone"><el-input v-model="state.createDraft.phone" :maxlength="CONTACT_DETAIL_MAX_LENGTH" placeholder="可填写座机、分机或国际号码" /></el-form-item>
        </div>
        <el-checkbox v-if="isOwnerDirectory && !taskDetailsOnly" v-model="state.saveToDirectory">{{ directorySaveLabel }}</el-checkbox>
      </el-form>
    </template>
    <template #validation><el-alert v-if="state.error" class="entrustment-party-picker__error" :title="state.error" type="error" :closable="false" show-icon /></template>
  </DirectoryPickerDialog>
</template>
