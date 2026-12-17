import { expect, test } from '@playwright/test'

const tokens = {
  '--rn-bg': '#0c0f14',
  '--rn-surface-1': '#14181f',
  '--rn-surface-2': '#1b2028',
  '--rn-border-deco': '#303b49',
  '--rn-border-control': '#6b7788',
  '--rn-text': '#f4f5f8',
  '--rn-text-secondary': '#a6afbf',
  '--rn-interactive': '#65d6fb',
  '--rn-interactive-hover': '#8be2ff',
  '--rn-interactive-strong': '#087da8',
  '--rn-on-interactive': '#0c0f14',
  '--rn-focus': '#8be2ff',
  '--rn-data-focus': '#ff7257',
  '--rn-data-other': '#65d6fb',
  '--rn-data-unknown': '#94a3b8',
  '--rn-success': '#49d6a0',
  '--rn-warning': '#f4bc59',
  '--rn-error': '#ff7185',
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
  expect(await tab.evaluate((el) => getComputedStyle(el, '::after').backgroundColor)).toBe(rgb('--rn-interactive'))
  const question = page.getByRole('region', { name: 'Review questions' }).locator('[aria-pressed="true"]')
  await expect(question).toHaveCSS('border-color', rgb('--rn-interactive'))
  const pair = page.getByRole('button', { name: 'Pair examples', exact: true })
  await expect(pair).toHaveCSS('background-color', rgb('--rn-interactive'))
  await expect(pair).toHaveCSS('color', rgb('--rn-on-interactive'))
  await expect(page.getByLabel('Mark round').first()).toHaveCSS('accent-color', rgb('--rn-interactive'))
})

test('keyboard focus uses the focus token', async ({ page }) => {
  await page.keyboard.press('Tab')
  const tab = page.getByRole('button', { name: 'Team', exact: true })
  await tab.focus()
  expect(await tab.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
  await expect(tab).toHaveCSS('outline-color', rgb('--rn-focus'))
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
    won: rgb('--rn-data-other'),
    lost: rgb('--rn-data-focus'),
    unknown: rgb('--rn-data-unknown'),
    inside: rgb('--rn-data-focus'),
    elsewhere: rgb('--rn-data-other'),
  })
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  const won = page.getByRole('region', { name: 'Team totals' }).locator('strong').nth(1)
  await expect(won).toHaveCSS('color', rgb('--rn-text'))
})