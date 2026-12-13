<script setup lang="ts">
import { ref } from 'vue'
import type { DropdownInstance } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'

const props = withDefaults(defineProps<{
  logoutLoading?: boolean
  canChangePassword?: boolean
}>(), {
  logoutLoading: false,
  canChangePassword: true,
})

const emit = defineEmits<{
  'change-password': []
  logout: []
}>()

const dropdown = ref<DropdownInstance>()

function handleCommand(command: string): void {
  if (command === 'change-password') {
    if (props.canChangePassword && !props.logoutLoading) emit('change-password')
    return
  }
  if (command === 'logout' && !props.logoutLoading) {
    emit('logout')
  }
}
</script>

<template>
  <el-dropdown
    ref="dropdown"
    class="account-manage-menu"
    trigger="click"
    placement="bottom-end"
    @command="handleCommand"
  >
    <el-button
      class="account-manage-menu__trigger"
      :loading="logoutLoading"
      @keydown.esc.stop.prevent="dropdown?.handleClose()"
    >
      管理账号
      <el-icon class="el-icon--right" aria-hidden="true"><ArrowDown /></el-icon>
    </el-button>
    <template #dropdown>
      <el-dropdown-menu
        class="account-manage-menu__dropdown"
        @keydown.esc.stop.prevent="dropdown?.handleClose()"
      >
        <el-dropdown-item command="change-password" :disabled="!canChangePassword || logoutLoading">
          修改密码
        </el-dropdown-item>
        <el-dropdown-item
          command="logout"
          class="account-manage-menu__logout"
          divided
          :disabled="logoutLoading"
        >
          {{ logoutLoading ? '正在退出…' : '退出登录' }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<style lang="scss" src="./AccountManageMenu.scss"></style>
