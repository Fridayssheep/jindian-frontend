import type { FinancePayeeSelectionFields } from './FinancePayee'

export interface PaymentRequestFormFields<Line extends PaymentRequestFeeLine = PaymentRequestFeeLine> extends FinancePayeeSelectionFields {
  businessRemark: string
  feeLines: Line[]
}
export interface PaymentRequestFeeLine { remark: string; amount: number }
export type PaymentRequestFieldPatch = Partial<Pick<PaymentRequestFormFields, 'businessRemark' | 'payeeAccountName' | 'payeeBankCard' | 'payeeBankName' | 'payeeAccountAttribute' | 'payeeAccountHolder' | 'storedPayeeBankCard'>>


export interface PaymentRequestFeeOptions {
  tableClass?: string; border?: boolean; fit?: boolean; tableLayout?: 'auto' | 'fixed'
  indexWidth?: number; remarkLabel?: string; remarkPlaceholder?: string; remarkMaxLength?: number
  remarkReadonly?: boolean
  remarkMinWidth?: number; amountLabel?: string; amountWidth?: number; removable?: boolean
  removeDisabled?: boolean; removeLabel?: string; removeTone?: 'primary' | 'danger'
}
