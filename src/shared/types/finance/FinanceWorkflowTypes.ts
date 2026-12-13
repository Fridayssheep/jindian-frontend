import type { Ref } from 'vue'

export interface FinanceWorkflowRecord {
  id: string
  version?: number
  allowedActions?: string[] | null
}
export type FinanceCommands = Record<string, (...args: never[]) => Promise<unknown>>
export interface FinanceRegistrationAdapter<Row extends FinanceWorkflowRecord, Commands extends FinanceCommands> {
  cacheKey: string
  list(signal?: AbortSignal): Promise<Row[]>
  get(id: string, signal?: AbortSignal): Promise<Row>
  commands: Commands
  /** 没有记录的创建仍由服务端核验；所有既有记录写动作明确声明服务端动作码。 */
  actionFor(name: keyof Commands, args: unknown[]): { id: string; action: string; version?: number } | null
  invalidate?: readonly (readonly unknown[])[]
}
export interface FinanceRegistrationOptions<Row extends FinanceWorkflowRecord, Commands extends FinanceCommands> {
  adapter: FinanceRegistrationAdapter<Row, Commands>
  recordId: Readonly<Ref<string>>
  enabled: Readonly<Ref<boolean>>
  listEnabled?: Readonly<Ref<boolean>>
}
