import { api } from '../http/client'

export interface InternalNotification {
  notificationId: string
  title: string
  content: string
  status: string
  readAt: string | null
  createdAt: string
}

export function listInternalNotifications(): Promise<InternalNotification[]> {
  return api('/messages/notifications')
}
