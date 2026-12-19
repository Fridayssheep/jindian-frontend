import type { Route } from '@playwright/test'
import type { FinanceObligationDisplay, FinancePartyDisplay, FinanceWorkflowPartyDisplay } from '../../src/shared/types/finance/FinancePartyDisplay'

export function partyDisplayFixture(kind: string, id: string, name: string | null): FinancePartyDisplay {
  return { kind, id, name, type: kind, nameSource: name ? 'MASTER' : 'NONE', resolutionStatus: name ? 'RESOLVED' : 'MISSING_NAME' }
}

export function obligationDisplayFixture(subjectName = '投标二部', counterpartyName = '凯健建设', obligationNo = 'WL202611130001'): FinanceObligationDisplay {
  return {
    obligationNo,
    subjectDisplay: partyDisplayFixture('SUBJECT', 'subject-1', subjectName),
    counterpartyDisplay: partyDisplayFixture('CUSTOMER', 'customer-1', counterpartyName),
    successorObligationNo: 'WL202611130002',
  }
}

export function workflowPartyFixture(responsibilities: FinancePartyDisplay[], cash?: FinancePartyDisplay): FinanceWorkflowPartyDisplay {
  const unique = new Set(responsibilities.map(party => JSON.stringify([party.kind, party.id])))
  return {
    responsibilityParties: responsibilities,
    responsibilityPartyMode: unique.size > 1 ? 'MULTIPLE' : unique.size ? 'SINGLE' : 'NONE',
    cashParties: cash ? [{ eventId: 'event-fixture', stage: 'ACTUAL', party: cash }] : [],
    cashPartyMode: cash ? 'SINGLE' : 'NONE',
  }
}

export const unitAccountContextRoute = '**/api/internal/finance/recipient-accounts/context?*'

export function fulfillUnitAccountContext(route: Route, accounts: unknown[], allowedActions: string[] = []) {
  const { searchParams } = new URL(route.request().url())
  return route.fulfill({ json: {
    departmentId: searchParams.get('departmentId'),
    counterpartyCategory: searchParams.get('counterpartyCategory'),
    counterpartyObjectId: searchParams.get('counterpartyObjectId'),
    accounts,
    allowedActions,
  } })
}
