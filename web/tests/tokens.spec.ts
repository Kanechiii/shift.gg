import { expect, test } from '@playwright/test'

const tokens = {
  '--sg-bg': '#0c0f14',
  '--sg-surface-1': '#14181f',
  '--sg-surface-2': '#1b2028',
  '--sg-border-deco': '#303b49',
  '--sg-border-control': '#6b7788',
  '--sg-text': '#f4f5f8',
  '--sg-text-secondary': '#a6afbf',
  '--sg-interactive': '#65d6fb',
  '--sg-interactive-hover': '#8be2ff',
  '--sg-interactive-strong': '#087da8',
  '--sg-on-interactive': '#0c0f14',
  '--sg-focus': '#8be2ff',
  '--sg-data-focus': '#ff7257',
  '--sg-data-other': '#65d6fb',
  '--sg-data-unknown': '#94a3b8',
  '--sg-success': '#49d6a0',
  '--sg-warning': '#f4bc59',
  '--sg-error': '#ff7185',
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
  await expect(pair).toHaveCSS('background-color', rgb('--sg-interactive'))
  await expect(pair).toHaveCSS('color', rgb('--sg-on-interactive'))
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
    won: rgb('--sg-data-other'),
    lost: rgb('--sg-data-focus'),
    unknown: rgb('--sg-data-unknown'),
    inside: rgb('--sg-data-focus'),
    elsewhere: rgb('--sg-data-other'),
  })
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  const won = page.getByRole('region', { name: 'Team totals' }).locator('strong').nth(1)
  await expect(won).toHaveCSS('color', rgb('--sg-text'))
})