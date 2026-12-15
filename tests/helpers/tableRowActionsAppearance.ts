import { expect, type Locator } from '@playwright/test'

export async function expectCompactActionButton(button: Locator) {
  await expect(button).toBeVisible()
  await expect(button).toHaveClass(/action-button/)
  await expect(button).not.toHaveClass(/is-link|is-text/)
  await expect(button).toHaveCSS('height', '26px')
  await expect(button).toHaveCSS('font-size', '13px')
  await expect(button).toHaveCSS('font-weight', '400')
  await expect(button).toHaveCSS('padding-left', '12px')
  await expect(button).toHaveCSS('padding-right', '12px')
  await expect(button).toHaveCSS('border-top-width', '1px')
  await expect(button).toHaveCSS('border-top-style', 'solid')
  await expect(button).toHaveCSS('margin-left', '0px')
  const label = button.locator(':scope > span').last()
  if (await label.count()) await expect(label).toHaveCSS('font-size', '13px')
}

/** 在实际业务页核对按钮外观，避免仅凭公共组件 import 判断样式已统一。 */
export async function expectUnifiedTableActions(actions: Locator) {
  await expect(actions).toBeVisible()
  await expect(actions.locator('button.is-link, button.is-text')).toHaveCount(0)
  const buttons = actions.locator(':scope > button')
  expect(await buttons.count()).toBeGreaterThan(0)
  for (const button of await buttons.all()) {
    await expectCompactActionButton(button)
  }
  await expect(actions).toHaveCSS('column-gap', '8px')
}
