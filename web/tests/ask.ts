import type { Page } from '@playwright/test'
import { topicDecks, topics } from '../src/questions'

// Open the deck that holds the question, then turn its card unless the answer already shows.
export async function ask(page: Page, question: string) {
  const [deck] = topicDecks.find(([, keys]) => keys.some((key) => topics[key] === question))!
  const guidance = page.getByRole('region', { name: 'Review questions' })
  const tab = guidance.getByRole('button', { name: deck, exact: true })
  if ((await tab.getAttribute('aria-pressed')) !== 'true') await tab.click()
  const card = guidance.locator('.flashcard').filter({ hasText: question })
  if ((await card.getAttribute('data-open')) == null) await card.locator('.flashFront').click()
}
