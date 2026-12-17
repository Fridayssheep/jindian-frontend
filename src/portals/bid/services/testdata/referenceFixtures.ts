import { writeApi } from '../http/client'

export interface InternalReferenceFixtureRequest {
  idempotencyKey: string
  definitionKey: string
  definitionVersion: string
  dictionaries?: Array<{ dictionaryType: string; itemCode: string; itemName: string; sortOrder?: number }>
  organizations?: Array<{ organizationCode: string; organizationName: string; status?: string }>
  subjects?: Array<{ subjectCode: string; subjectName: string }>
  departments?: Array<{ departmentCode: string; departmentName: string; subjectCode?: string }>
  persons?: Array<{ fixtureKey: string; displayName: string; status?: string }>
  projects?: Array<{ fixtureKey: string; standardName: string; projectLocation: string; projectType: string }>
}

export async function seedInternalReferenceFixtures(input: InternalReferenceFixtureRequest): Promise<unknown> {
  return writeApi('/test-data/reference-fixtures', 'POST', input)
}
