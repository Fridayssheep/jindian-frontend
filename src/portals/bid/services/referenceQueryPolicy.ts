/** 字典短时复用；账户与确认接口继续按各自业务上下文实时核验。 */
export const dictionaryQueryOptions = { staleTime: 60_000, cacheTime: 5 * 60_000, retry: false } as const
export const referenceQueryKeys = {
  organizationPersons: (scope: string, department: string, keyword: string, page: number, pageSize: number) => ['internal', 'organization', 'persons', scope, department, keyword, page, pageSize] as const,
  tenderDictionary: (type: string, scope: string) => ['internal', 'tender', 'dictionary', type, scope] as const,
  financeDictionaries: (scope: string) => ['internal', 'finance', 'dictionaries', scope] as const,
  paymentCategories: (scope: string) => ['internal', 'finance', 'payment-request-categories', scope] as const,
  receiptAccounts: (scope: string, subject: string, department: string, bondTaskId: string) => ['internal', 'income', 'accounts', scope, subject, department, bondTaskId ? 'bond-refund' : 'directory', bondTaskId] as const,
}
