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
        return html.replace('</body>', () => '<template id="licenses">' + notices + '</template></body>')
      },
    },
  ],
  base: './',
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.ts'] },
})
