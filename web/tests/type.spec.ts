import { expect, test, type Page } from '@playwright/test'

const scale = {
  '--rn-space-1': '4px',
  '--rn-space-2': '8px',
  '--rn-space-3': '12px',
  '--rn-space-4': '16px',
  '--rn-space-5': '24px',
  '--rn-space-6': '32px',
  '--rn-radius-compact': '4px',
  '--rn-radius-control': '6px',
  '--rn-radius-surface': '8px',
  '--rn-type-meta': '12px',
  '--rn-type-evidence': '13px',
  '--rn-type-body': '14px',
  '--rn-type-heading': '16px',
  '--rn-type-workspace': '20px',
  '--rn-type-value': '28px',
  '--rn-leading-tight': '1.25',
  '--rn-leading-body': '1.5',
}

async function smallText(page: Page, where: string) {
  const found = await page.evaluate(() => {
    const out = new Set<string>()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement
      if (!el || !node.textContent?.trim() || el.closest('svg, .cover')) continue
      const css = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      if (css.visibility !== 'visible' || box.width <= 1 || box.height <= 1) continue
      const size = parseFloat(css.fontSize)
      if (size < 12) out.add(el.tagName.toLowerCase() + (el.className ? '.' + el.className : '') + ' ' + size + 'px')
    }
    return [...out]
  })
  expect.soft(found, where).toEqual([])
}

test('spacing, radius and type scale tokens are defined at the root', async ({ page }) => {
  await page.goto('/')
  const actual = await page.evaluate((names) => {
    const css = getComputedStyle(document.documentElement)
    return Object.fromEntries(names.map((n) => [n, css.getPropertyValue(n).trim()]))
  }, Object.keys(scale))
  expect(actual).toEqual(scale)
})

for (const width of [1366, 375]) {
  test('visible interface text stays at 12 px or larger at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await page.getByLabel('Mark round').first().check()
    await expect(page.getByRole('button', { name: /Review brief/ }).locator('b')).toHaveText('1')
    for (const tab of ['Team', 'Utility', 'Operator', 'Compare']) {
      const button = page.getByRole('button', { name: tab, exact: true })
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await smallText(page, tab + ' at ' + width + ' px')
    }
    await page.getByRole('button', { name: /Review brief/ }).click()
    await smallText(page, 'brief at ' + width + ' px')
    await page.getByRole('button', { name: 'Close', exact: true }).click()
  })
}