import { expect, type Locator } from '@playwright/test'

/** Select through the visible Element Plus menu, using the label a user sees. */
export async function chooseAdminOption(control: Locator, name: string | RegExp) {
  await control.click()
  const listboxId = await control.getAttribute('aria-controls')
  await control.page().locator(`[id="${listboxId}"]`).getByRole('option', { name, exact: true }).click()
}

export async function expectAdminSelection(control: Locator, label: string) {
  const select = control.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " el-select ")][1]')
  await expect(select.locator('.el-select__selected-item').filter({ hasText: label })).toBeVisible()
}
