import type { TagProps } from 'element-plus'

export interface ParticipantDisplayItem {
  id: string
  roleLabel: string
  name: string
  statusLabel?: string
  statusTone?: TagProps['type']
  description?: string
}
