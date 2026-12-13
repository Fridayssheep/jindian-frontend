import type { Component } from 'vue'

export type TableRowActionEmphasis = 'primary' | 'negative' | 'outline' | 'secondary' | 'default'
export type TableRowActionTone = 'primary' | 'success' | 'warning' | 'danger' | 'info'

/** 表格操作统一为 26px 描边按钮；默认白底灰边，办理动作浅色底，警示/危险/成功动作保留语义色。按 actions 顺序展示。 */
export interface TableRowActionItem {
  key: string
  label: string
  emphasis?: TableRowActionEmphasis
  tone?: TableRowActionTone
  icon?: Component
  title?: string
  disabled?: boolean
  loading?: boolean
}
