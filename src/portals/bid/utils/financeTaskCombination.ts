import type { InternalTaskFinanceRelationshipContext } from '../services/finance/types'

/**
 * Returns the page-level reason why finance tasks cannot share one registration.
 * This is intentionally separate from the FinanceRelationshipMapping rules:
 * it compares the identity of tasks selected together, not how one task creates
 * its relationships or cash events.
 */
export function financeTaskCombinationIssue(
  contexts: readonly InternalTaskFinanceRelationshipContext[],
): string | undefined {
  const tasks = [...new Map(contexts.map((context) => [context.taskId, context])).values()]
  if (tasks.length < 2) return undefined

  if (tasks.some((context) => context.taskType !== tasks[0]?.taskType)) {
    return '二级任务类型不一致，不能在同一笔请款或收款中处理。'
  }

  const partySignatures = tasks.map((context) => {
    if (!context.participants.length) return undefined

    const parties: Array<string | undefined> = context.participants.map((participant) => {
      if (participant.resolutionStatus !== 'RESOLVED'
        || !participant.role
        || !participant.counterpartyKind
        || !participant.counterpartyId
        || !participant.financeSubjectId) return undefined

      return JSON.stringify([
        participant.role,
        participant.counterpartyKind,
        participant.counterpartyId,
        participant.financeSubjectId,
      ])
    })

    const resolvedParties = parties.filter((party): party is string => Boolean(party))
    if (resolvedParties.length !== parties.length) return undefined
    return JSON.stringify(resolvedParties.sort())
  })

  if (partySignatures.some((signature) => !signature)) {
    return '部分二级任务的往来主体尚未完整解析，暂时不能合并办理。请先补全任务关联主体后重试。'
  }

  if (partySignatures.some((signature) => signature !== partySignatures[0])) {
    return '二级任务涉及的往来主体不一致，不能在同一笔请款或收款中处理。'
  }

  return undefined
}
