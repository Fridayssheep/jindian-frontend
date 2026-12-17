export interface InternalApiFeatureInput {
  isDevelopment: boolean
  portalKey: string | undefined
  productionOptIn: boolean
}

/** Internal APIs are available in the bid dev prototype or an explicitly opted-in bid production build. */
export function isInternalApiEnabled({ isDevelopment, portalKey, productionOptIn }: InternalApiFeatureInput): boolean {
  return portalKey === 'bid' && (isDevelopment || productionOptIn)
}
