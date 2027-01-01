import type { Page } from '@playwright/test'
import type { Topic } from '../src/questions'

export async function selectFocus(page: Page, topic: Topic) {
  const focus = page.getByRole('region', { name: 'Brief focus' })
  const select = focus.getByLabel('Brief topic')
  if (!await select.isVisible()) await focus.locator('summary').click()
  await select.selectOption(topic)
}
