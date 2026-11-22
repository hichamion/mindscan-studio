/**
 * Tiny PWA build step (no extra dependencies): writes a service worker that
 * precaches the app shell (every built file) so the app opens offline, and
 * lists the heavy OCR / PDF runtime files that the user can download for
 * offline use on demand from Settings.
 */
import { createHash } from 'node:crypto'
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'

function walk(dir: string, base: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p, base))
    else out.push(relative(base, p).split(sep).join('/'))
  }
  return out
}

export function pwa(swSource: string): Plugin {
  return {
    name: 'mindscan-pwa',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const pub = join(process.cwd(), 'public')
      const publicFiles = walk(pub, pub).filter((f) => !f.startsWith('_') && f !== 'sw.js')
      const isExtra = (f: string) => f.startsWith('pdfjs/') || f.startsWith('tesseract/')
      const shell = ['./', ...Object.keys(bundle).filter((f) => !f.endsWith('.map')), ...publicFiles.filter((f) => !isExtra(f))]
      const extra = publicFiles.filter(isExtra)
      const version = createHash('sha256').update(Object.keys(bundle).sort().join('|')).digest('hex').slice(0, 12)
      const code = swSource
        .replace('__VERSION__', version)
        .replace('__SHELL__', JSON.stringify(shell.map((f) => (f === './' ? f : `./${f}`))))
        .replace('__EXTRA__', JSON.stringify(extra.map((f) => `./${f}`)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code })
    },
  }
}
