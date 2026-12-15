<script setup lang="ts">
import { redirectToLogin } from '../../bootstrap/loginUrl'
import { computed, ref, watch } from 'vue'
import type { DropdownInstance } from 'element-plus'
import { UserFilled } from '@element-plus/icons-vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { changeInternalAccountPassword, getInternalIdentity, internalIdentityQueryKey, logoutInternalAccount } from '../../services/internalSession'
import AccountManageMenu from '../auth/AccountManageMenu/AccountManageMenu.vue'
import ChangePasswordDialog from '../auth/ChangePasswordDialog/ChangePasswordDialog.vue'
import PortalFrame from '../PortalFrame/PortalFrame.vue'

type MenuItem = { path: string; label: string; group?: string; icon?: string; groupIcon?: string }
const props = defineProps<{ title: string; organization: string; menus: MenuItem[]; contextLabel?: string; homePath?: string }>()
const queryClient = useQueryClient()
const sessionQuery = useQuery(internalIdentityQueryKey, getInternalIdentity, { retry: false, refetchOnWindowFocus: true })
const logoutMutation = useMutation(logoutInternalAccount, {
  retry: false,
  onSuccess: () => {
    window.dispatchEvent(new Event('jindian:internal-session-ended'))
    queryClient.clear()
    redirectToLogin()
  },
})
watch(sessionQuery.error, error => {
  if (error) {
    queryClient.clear()
    redirectToLogin()
  }
})
const sessionError = computed(() => logoutMutation.error.value instanceof Error ? logoutMutation.error.value.message : '')
const displayName = computed(() => sessionQuery.data.value?.displayName || props.organization)
const accountMenu = ref<DropdownInstance>()
const changePasswordOpen = ref(false)

function openChangePassword(): void {
  changePasswordOpen.value = true
}

function logout(): void {
  if (!logoutMutation.isLoading.value) logoutMutation.mutate()
}

function handleMobileCommand(command: string): void {
  if (command === 'change-password') {
    openChangePassword()
    return
  }
  if (command === 'logout') logout()
}
</script>

<template>
  <PortalFrame :title="title" :menus="menus" :home-path="homePath">
    <template v-if="contextLabel || $slots['session-context']" #context>
      <slot name="session-context" />
      <span v-if="contextLabel" class="portal-context-label" :title="contextLabel">{{ contextLabel }}</span>
    </template>
    <template #session>
      <div class="portal-session-desktop">
        <span class="portal-session-name" :title="displayName">{{ displayName }}</span>
        <AccountManageMenu
          :logout-loading="logoutMutation.isLoading.value"
          @change-password="openChangePassword"
          @logout="logout"
        />
      </div>
      <el-dropdown ref="accountMenu" class="portal-session-mobile" trigger="click" placement="bottom-end" @command="handleMobileCommand">
        <el-button class="portal-account-menu-trigger" text :aria-label="`账号菜单：${displayName}`" @keydown.esc.stop.prevent="accountMenu?.handleClose()"><el-icon><UserFilled /></el-icon></el-button>
        <template #dropdown><el-dropdown-menu class="portal-account-menu" @keydown.esc.stop.prevent="accountMenu?.handleClose()">
          <el-dropdown-item disabled class="portal-account-menu-name">{{ displayName }}</el-dropdown-item>
          <el-dropdown-item command="change-password" :disabled="logoutMutation.isLoading.value">修改密码</el-dropdown-item>
          <el-dropdown-item command="logout" class="account-manage-menu__logout" divided :disabled="logoutMutation.isLoading.value">{{ logoutMutation.isLoading.value ? '正在退出…' : '退出登录' }}</el-dropdown-item>
        </el-dropdown-menu></template>
      </el-dropdown>
    </template>
    <template #notice><p v-if="sessionError" class="portal-session-error" role="alert">{{ sessionError }}</p></template>
    <slot><router-view /></slot>
    <ChangePasswordDialog v-model="changePasswordOpen" :submit-password="changeInternalAccountPassword" />
  </PortalFrame>
</template>
