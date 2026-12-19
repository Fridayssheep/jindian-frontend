import { expect, type Locator, type Page } from '@playwright/test'

type TestFile = { name: string; mimeType: string; buffer: Buffer }

export async function openLocalFileChooser(page: Page, trigger: Locator) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()])
  await expect(page.getByRole('dialog', { name: '选择文件', exact: true })).toHaveCount(0)
  return chooser
}

export async function selectLocalFile(page: Page, trigger: Locator, file: TestFile | TestFile[]) {
  const chooser = await openLocalFileChooser(page, trigger)
  await chooser.setFiles(file)
}
