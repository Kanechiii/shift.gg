// Drive a packaged app through the fictional example and generated match files.
// Run through tools/desktop_smoke.py, which supplies both paths.
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const path = require('node:path')
const { _electron } = createRequire(path.join(__dirname, '..', 'web', 'package.json'))('@playwright/test')

const [executablePath, folder, empty] = process.argv.slice(2)
// The service refuses match folders in CI. This folder holds generated fiction only.
const env = { ...process.env }
delete env.CI
delete env.GITHUB_ACTIONS

async function main() {
  const app = await _electron.launch({ executablePath, env, args: process.platform === 'linux' ? ['--no-sandbox'] : [] })
  try {
    const page = await app.firstWindow()
    const failures = []
    page.on('pageerror', (error) => failures.push(error.message))
    const source = () => page.evaluate(() => document.documentElement.dataset.source)
    const click = (id) => app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu().getMenuItemById(id).click() }, id)
    const pick = (path) => app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
      dialog.showMessageBox = async (_window, options) => { globalThis.warning = options.message; return { response: 0 } }
      dialog.showMessageBoxSync = () => { globalThis.asked = (globalThis.asked || 0) + 1; return globalThis.answer || 0 }
    }, path)
    const until = async (check, what) => {
      for (let i = 0; i < 150; i++) {
        if (await check().catch(() => false)) return
        await new Promise((done) => setTimeout(done, 200))
      }
      throw Error('Timed out waiting for ' + what)
    }

    await until(async () => (await source()) === 'synthetic', 'the fictional example')
    for (const name of ['Team', 'Habits', 'Operator', 'Compare', 'Utility']) {
      const view = page.getByRole('tab', { name, exact: true }).or(page.getByRole('button', { name, exact: true })).first()
      await view.click()
      await page.getByRole('heading', { name: new RegExp(name, 'i') }).first().waitFor()
    }
    console.log('Fictional example: five views opened')

    await pick(empty)
    await click('open')
    await until(() => app.evaluate(() => globalThis.warning === 'This folder could not be opened'), 'the folder warning')
    assert.equal(await source(), 'synthetic')
    console.log('Wrong folder: explained, review kept')

    // A draft must survive a canceled switch.
    await page.getByRole('button', { name: 'Pair examples' }).first().click()
    await pick(folder)
    await click('open')
    await until(() => app.evaluate(() => globalThis.asked === 1), 'the draft question')
    assert.equal(await source(), 'synthetic')
    console.log('Unsaved marks: asked before switching')

    await app.evaluate(() => { globalThis.answer = 1 })
    await until(async () => {
      if (page.url().startsWith('http://127.0.0.1:')) return true
      await click('open')
      await new Promise((done) => setTimeout(done, 1500))
      return false
    }, 'the match picker')
    const origin = new URL(page.url()).origin
    await page.getByRole('button', { name: /^Load \d+ match|^Load/ }).first().waitFor()
    const choices = page.getByRole('checkbox')
    if (!(await page.getByRole('checkbox', { checked: true }).count())) await choices.first().check()
    await page.getByRole('button', { name: /^Load/ }).first().click()
    await until(async () => (await source()) === 'local', 'the local review')
    await page.getByText('Comets').first().waitFor()
    console.log('Generated match files: imported and reviewed')

    await click('example')
    await until(async () => (await source()) === 'synthetic', 'the return to the example')
    await until(() => fetch(origin).then(() => false, () => true), 'the local service to stop')
    assert.deepEqual(failures, [])
    console.log('Returned to the example: local service stopped')
  } finally {
    await app.evaluate(() => { globalThis.answer = 1 }).catch(() => {})
    await app.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
