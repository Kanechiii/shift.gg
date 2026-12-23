import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'
const notices = ['LICENSE', 'THIRD_PARTY_NOTICES.txt']
  .map((name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8'))
  .join('\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
export default defineConfig({
  // Only explicitly imported assets belong in the fictional preview.
  publicDir: false,
  envDir: false,
  envPrefix: [],
  plugins: [
    viteSingleFile(),
    {
      name: 'bundle-notices',
      transformIndexHtml(html) {
        // The offline Python launcher checks this stamp before opening the standalone bundle.
        const digest = createHash('sha256')
        for (const name of [
          'demo.json', 'duel.json', 'players.webp', 'agents.webp', 'cover.webp', 'atlas.webp', 'decks.webp',
          'encounters.ts', 'FieldGuide.tsx',
        ]) {
          digest.update(readFileSync(new URL('./src/' + name, import.meta.url)))
        }
        const stamp = '<meta name="shift-gg-demo" content="' + digest.digest('hex') + '">'
        return html.replace('<head>', '<head>' + stamp).replace('</body>', () => '<template id="licenses">' + notices + '</template></body>')
      },
    },
  ],
  base: './',
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.ts'] },
})
