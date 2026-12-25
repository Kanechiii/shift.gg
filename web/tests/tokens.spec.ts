import { expect, test } from '@playwright/test'

const tokens = {
  '--sg-bg': '#f4f6fa',
  '--sg-surface-1': '#ffffff',
  '--sg-surface-2': '#f2f5f9',
  '--sg-border-deco': '#dce4ee',
  '--sg-border-control': '#738098',
  '--sg-text': '#152136',
  '--sg-text-secondary': '#43556a',
  '--sg-interactive': '#065ecb',
  '--sg-interactive-hover': '#004db0',
  '--sg-interactive-strong': '#095bb7',
  '--sg-on-interactive': '#ffffff',
  '--sg-focus': '#005be0',
  '--sg-data-focus': '#c03b21',
  '--sg-data-other': '#09669f',
  '--sg-data-unknown': '#748398',
  '--sg-data-possession': '#6747b5',
  '--sg-result-won': '#00724e',
  '--sg-result-lost': '#43556a',
  '--sg-success': '#00724e',
  '--sg-warning': '#985000',
  '--sg-error': '#b72241',
}
type Token = keyof typeof tokens
const rgb = (name: Token) =>
    'rgb(' + [1, 3, 5].map((i) => parseInt(tokens[name].slice(i, i + 2), 16)).join(', ') + ')'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('semantic design tokens are defined at the root', async ({ page }) => {
  const actual = await page.evaluate((names) => {
    const css = getComputedStyle(document.documentElement)
    return Object.fromEntries(names.map((n) => [n, css.getPropertyValue(n).trim().toLowerCase()]))
  }, Object.keys(tokens))
  expect(actual).toEqual(tokens)
})

test('interface selection uses interaction tokens instead of the analytical coral', async ({ page }) => {
  const tab = page.getByRole('button', { name: 'Utility', exact: true })
  await expect(tab).toHaveAttribute('aria-pressed', 'true')
  expect(await tab.evaluate((el) => getComputedStyle(el, '::after').backgroundColor)).toBe(rgb('--sg-interactive'))
  const question = page.getByRole('region', { name: 'Review questions' }).locator('[aria-pressed="true"]')
  await expect(question).toHaveCSS('border-color', rgb('--sg-interactive'))
  const pair = page.getByRole('button', { name: 'Pair examples', exact: true })
  // The stage keeps the dark palette, where the interaction color is light blue.
  const lead = page.getByRole('button', { name: 'Review the 7 exceptions' })
  await expect(lead).toHaveCSS('background-color', 'rgb(130, 202, 255)')
  await expect(pair).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(page.getByLabel('Mark round').first()).toHaveCSS('accent-color', rgb('--sg-interactive'))
})

test('keyboard focus uses the focus token', async ({ page }) => {
  await page.keyboard.press('Tab')
  const tab = page.getByRole('button', { name: 'Team', exact: true })
  await tab.focus()
  expect(await tab.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
  await expect(tab).toHaveCSS('outline-color', rgb('--sg-focus'))
})

test('round outcomes and area states keep distinct analytical tokens', async ({ page }) => {
  const colours = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.innerHTML =
        '<div class="strip"><i class="win"></i><i class="loss"></i><i></i></div>' +
        '<span class="dot warm"></span><span class="dot cool"></span>'
    document.body.append(probe)
    const [won, lost, unknown, inside, elsewhere] = [...probe.querySelectorAll('i, .dot')].map(
        (el) => getComputedStyle(el).backgroundColor,
    )
    probe.remove()
    return { won, lost, unknown, inside, elsewhere }
  })
  expect(colours).toEqual({
    won: rgb('--sg-result-won'),
    lost: rgb('--sg-result-lost'),
    unknown: rgb('--sg-data-unknown'),
    inside: rgb('--sg-data-focus'),
    elsewhere: rgb('--sg-data-other'),
  })
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  const won = page.getByRole('region', { name: 'Team totals' }).locator('strong').nth(1)
  await expect(won).toHaveCSS('color', rgb('--sg-text'))
})