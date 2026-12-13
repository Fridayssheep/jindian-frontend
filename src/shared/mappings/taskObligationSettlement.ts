export const taskObligationSettlementRules = {
  BOND_REFUND: {
    confirmation: 'BOND_REFUND_CONFIRMED',
    scope: 'MATCHED_CUSTOMER_AND_ORIGINAL_ENTRUSTMENT_OBLIGATIONS',
    amountBasis: 'RECOVERED_PRINCIPAL',
    ledgerCategory: {
      categoryType: 'FIN_PAYMENT_CATEGORY',
      categoryCode: 'CURRENT_ACCOUNT',
      subcategoryCode: 'CURRENT_ACCOUNT_01',
      parentLabel: '往来',
      childLabel: '投标保证金',
    },
  },
  TENDER_SETTLEMENT: {
    confirmation: 'TENDER_SETTLEMENT_CONFIRMED',
    scope: 'FROZEN_SETTLEMENT_SOURCES_AND_NET_RESULT',
    amountBasis: 'CONFIRMED_SETTLEMENT',
  },
  COMMISSION_COLLECTION: {
    confirmation: 'RESPONSIBILITY_SETTLEMENT_CONFIRMED',
    scope: 'SPECIFIED_COMMISSION_OBLIGATIONS',
    amountBasis: 'CONFIRMED_ALLOCATION',
  },
  EXPENSE_REIMBURSEMENT: {
    confirmation: 'RESPONSIBILITY_SETTLEMENT_CONFIRMED',
    scope: 'SPECIFIED_COST_OBLIGATIONS',
    amountBasis: 'CONFIRMED_ALLOCATION',
  },
} as const
