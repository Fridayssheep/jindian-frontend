<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import PageHeading from '../../../../shared/components/PageHeading/PageHeading.vue'
import BusinessDictionary from '../../components/management/BusinessDictionaryWorkspace/BusinessDictionaryWorkspace.vue'
import FinanceDictionary from '../../components/management/FinanceDictionaryWorkspace/FinanceDictionaryWorkspace.vue'
import AccountIdentity from '../../components/management/AccountIdentityWorkspace/AccountIdentityWorkspace.vue'
import AccountingSubjects from '../../components/management/AccountingSubjectsWorkspace/AccountingSubjectsWorkspace.vue'
import CustomerDirectory from '../../components/management/CustomerDirectoryWorkspace/CustomerDirectoryWorkspace.vue'
import BrandPeople from '../../components/management/BrandPeopleWorkspace/BrandPeopleWorkspace.vue'
import Organization from '../../components/management/OrganizationWorkspace/OrganizationWorkspace.vue'
import Audit from '../../components/management/AuditWorkspace/AuditWorkspace.vue'
import Catalog from '../../pages/GovernancePage/GovernancePage.vue'
import { adminWorkspaces } from '../../services/governanceCatalog'
import { useAdminWorkspaceAccess } from '../../composable/useAdminWorkspaceAccess'
const workspace = useAdminWorkspaceAccess(), route = useRoute()
const title = computed(() => adminWorkspaces.find(item => item.path === route.path)?.label || '管理控制台')
const area = computed(() => route.path.split('/')[1]), view = computed(() => route.path.split('/')[2])
const bankRoute = computed(() => area.value === 'master-data' && view.value === 'banks')
const authorizationError = computed(() => workspace.identity.error.value
  ? '管理员授权核验失败，请刷新授权后重试。' : '')
watch(() => route.path, workspace.clearWorkspace)
onBeforeUnmount(workspace.clearWorkspace)
</script>
<template><section class="admin-management-page">
  <PageHeading :title="title" />
  <p v-if="workspace.identity.isLoading.value" role="status">正在核验管理员授权…</p>
  <el-alert v-else-if="!workspace.hasAdministratorGrant.value" :title="authorizationError || '需要具有全局范围的超级管理员授权，当前账号无法维护配置。'" type="error" :closable="false" />
  <template v-else>

  <el-alert v-if="authorizationError" :title="authorizationError" type="error" :closable="false" />
  <AccountingSubjects v-if="bankRoute" :banking="true" :key="route.path + workspace.accountId.value" />
  <fieldset v-else :disabled="!workspace.ready.value" :inert="!workspace.ready.value" :aria-busy="workspace.identity.isFetching.value" class="admin-maintenance" :key="route.path + workspace.accountId.value">
    <BrandPeople v-if="area === 'organization' && view === 'brand-people'" /><Organization v-else-if="area === 'organization'" :mode="view" />
    <AccountIdentity v-else-if="area === 'access' && view === 'accounts'" />
    <Catalog v-else-if="area === 'access'" :section="view" />
    <CustomerDirectory v-else-if="area === 'master-data' && view === 'customers'" />
    <CustomerDirectory v-else-if="area === 'master-data' && view === 'owners'" kind="OWNER" title="业主单位" />
    <AccountingSubjects v-else-if="area === 'master-data'" :banking="false" />
    <BusinessDictionary v-else-if="area === 'dictionaries' && view === 'business'" />
    <FinanceDictionary v-else-if="area === 'dictionaries'" />
    <Audit v-else-if="area === 'audit'" :domain="view" />
  </fieldset></template>
</section></template>
<style scoped lang="scss" src="./ConfigurationWorkspacePage.scss"></style>
