<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from 'vue-query'
import { internalIdentity, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { listInternalNotifications, type InternalNotification } from '../../services/messaging/notifications'

const query = useQuery<InternalNotification[], Error>({
  queryKey: computed(() => ['internal', 'tender', 'notifications', internalIdentity.value?.accountId || 'anonymous']),
  queryFn: listInternalNotifications,
  enabled: computed(() => internalIntegrationEnabled && internalIdentity.value !== null),
})
const notifications = computed(() => (query.data.value as InternalNotification[] | undefined) || [])
function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <div class="messages-page">
    <section class="messages-panel panel">
      <el-alert v-if="query.error.value" type="error" :closable="false" title="通知读取失败">
        {{ query.error.value.message }}
      </el-alert>
      <el-alert v-else-if="!internalIntegrationEnabled || !internalIdentity" type="info" :closable="false" title="当前没有可用的后端会话">
        登录后才能读取与当前账号相关的通知。
      </el-alert>
      <el-skeleton v-else-if="query.isLoading.value" :rows="4" animated />
      <el-empty v-else-if="notifications.length === 0" description="暂无通知" />
      <ul v-else class="message-list" aria-label="通知列表">
        <li v-for="item in notifications" :key="item.notificationId" class="message-item" :class="{ unread: item.status === 'UNREAD' }">
          <div class="message-status"><span class="status-dot" aria-hidden="true" />{{ item.status === 'UNREAD' ? '未读' : '已读' }}</div>
          <div class="message-body">
            <h3>{{ item.title }}</h3>
            <p>{{ item.content }}</p>
          </div>
          <time :datetime="item.createdAt">{{ formatTime(item.createdAt) }}</time>
        </li>
      </ul>
      <p v-if="query.isSuccess.value && notifications.length" class="messages-note">通知状态由后端返回；当前版本暂未提供标记已读操作。</p>
    </section>
  </div>
</template>

<style scoped lang="scss" src="./MessagesPage.scss"></style>
